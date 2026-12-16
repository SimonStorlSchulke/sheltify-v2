package services

import (
	"encoding/binary"
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"regexp"
	"sheltify-backend/repository"
	"sheltify-backend/shtypes"
	"strconv"
)

// StoredImageSize reads the pixel size of the largest stored file of an image: the scaled webp, or the
// viewBox of an svg. The websites use it to reserve the space of images before they are loaded.
func StoredImageSize(media *shtypes.MediaFile) (width int, height int, err error) {
	if media.NonImage {
		return 0, 0, errors.New("not an image")
	}
	if shtypes.IsSvgFileName(media.OriginalFileName) {
		return svgSize(filepath.Join("uploads", media.ID+".svg"))
	}
	return webpSize(filepath.Join("uploads", media.ID+"_"+media.LargestAvailableSize+".webp"))
}

// SetStoredImageSize sets the size of the stored image files, or 0 if it cannot be read.
func SetStoredImageSize(media *shtypes.MediaFile) {
	width, height, err := StoredImageSize(media)
	if err != nil {
		fmt.Printf("could not read the size of image %s: %v\n", media.ID, err)
	}
	media.Width, media.Height = width, height
}

// BackfillImageSizes stores the size of all images that have none yet, e.g. uploaded before sizes were stored.
func BackfillImageSizes() {
	media, err := repository.GetImagesWithoutSize()
	if err != nil {
		fmt.Println("could not load images without size:", err)
		return
	}

	failed := 0
	for _, m := range media {
		width, height, err := StoredImageSize(m)
		if err != nil {
			failed++
			continue
		}
		if err := repository.UpdateMediaFileSize(m.ID, width, height); err != nil {
			failed++
		}
	}
	if len(media) > 0 {
		fmt.Printf("stored the size of %d of %d images without size\n", len(media)-failed, len(media))
	}
}

// webpSize reads the canvas size from the header of a lossy (VP8), lossless (VP8L) or extended (VP8X) webp.
func webpSize(path string) (int, int, error) {
	file, err := os.Open(path)
	if err != nil {
		return 0, 0, err
	}
	defer file.Close()

	header := make([]byte, 30)
	if _, err := io.ReadFull(file, header); err != nil {
		return 0, 0, err
	}
	if string(header[0:4]) != "RIFF" || string(header[8:12]) != "WEBP" {
		return 0, 0, errors.New("not a webp file")
	}

	data := header[20:]
	switch string(header[12:16]) {
	case "VP8 ":
		if data[3] != 0x9d || data[4] != 0x01 || data[5] != 0x2a {
			return 0, 0, errors.New("invalid VP8 frame")
		}
		width := int(binary.LittleEndian.Uint16(data[6:8]) & 0x3fff)
		height := int(binary.LittleEndian.Uint16(data[8:10]) & 0x3fff)
		return width, height, nil
	case "VP8L":
		if data[0] != 0x2f {
			return 0, 0, errors.New("invalid VP8L signature")
		}
		bits := binary.LittleEndian.Uint32(data[1:5])
		return int(bits&0x3fff) + 1, int((bits>>14)&0x3fff) + 1, nil
	case "VP8X":
		width := int(data[4]) | int(data[5])<<8 | int(data[6])<<16
		height := int(data[7]) | int(data[8])<<8 | int(data[9])<<16
		return width + 1, height + 1, nil
	}
	return 0, 0, errors.New("unknown webp format")
}

var (
	svgTagPattern     = regexp.MustCompile(`(?is)<svg\b[^>]*>`)
	svgViewBoxPattern = regexp.MustCompile(`(?i)\bviewBox\s*=\s*["']\s*[-\d.eE]+[\s,]+[-\d.eE]+[\s,]+([\d.eE]+)[\s,]+([\d.eE]+)\s*["']`)
	svgWidthPattern   = regexp.MustCompile(`(?i)\swidth\s*=\s*["']\s*([\d.]+)\s*(px)?\s*["']`)
	svgHeightPattern  = regexp.MustCompile(`(?i)\sheight\s*=\s*["']\s*([\d.]+)\s*(px)?\s*["']`)
)

// svgSize reads the size of an svg from the viewBox of its root element, or from its width and height in px.
func svgSize(path string) (int, int, error) {
	content, err := os.ReadFile(path)
	if err != nil {
		return 0, 0, err
	}
	tag := svgTagPattern.Find(content)
	if tag == nil {
		return 0, 0, errors.New("no svg element")
	}

	if match := svgViewBoxPattern.FindSubmatch(tag); match != nil {
		if width, height, ok := parseSize(match[1], match[2]); ok {
			return width, height, nil
		}
	}
	widthMatch, heightMatch := svgWidthPattern.FindSubmatch(tag), svgHeightPattern.FindSubmatch(tag)
	if widthMatch != nil && heightMatch != nil {
		if width, height, ok := parseSize(widthMatch[1], heightMatch[1]); ok {
			return width, height, nil
		}
	}
	return 0, 0, errors.New("svg has neither a viewBox nor a size in px")
}

func parseSize(widthText []byte, heightText []byte) (int, int, bool) {
	width, err1 := strconv.ParseFloat(string(widthText), 64)
	height, err2 := strconv.ParseFloat(string(heightText), 64)
	if err1 != nil || err2 != nil || width < 0.5 || height < 0.5 {
		return 0, 0, false
	}
	return int(width + 0.5), int(height + 0.5), true
}
