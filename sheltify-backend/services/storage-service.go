package services

import (
	"os"
	"sheltify-backend/repository"
)

type FileUsage struct {
	Bytes int64
	Files int
}

func (u *FileUsage) add(bytes int64) {
	u.Bytes += bytes
	u.Files++
}

type UploadsUsage struct {
	Tenant FileUsage
	Total  FileUsage
	// Unassigned are files that belong to no media entry of any tenant.
	Unassigned FileUsage
}

const mediaIDLength = 36

// GetUploadsUsage sums up the uploads folder. Stored files are named after their media id
// followed by a size suffix or file extension.
func GetUploadsUsage(tenant string) (UploadsUsage, error) {
	usage := UploadsUsage{}

	mediaTenants, err := repository.GetMediaTenantIDs()
	if err != nil {
		return usage, err
	}

	entries, err := os.ReadDir(uploadsDir)
	if os.IsNotExist(err) {
		return usage, nil
	}
	if err != nil {
		return usage, err
	}

	for _, entry := range entries {
		if entry.IsDir() {
			continue
		}
		info, err := entry.Info()
		if err != nil {
			continue
		}
		size := info.Size()
		usage.Total.add(size)

		name := entry.Name()
		fileTenant, known := "", false
		if len(name) >= mediaIDLength {
			fileTenant, known = mediaTenants[name[:mediaIDLength]]
		}
		switch {
		case !known:
			usage.Unassigned.add(size)
		case fileTenant == tenant:
			usage.Tenant.add(size)
		}
	}
	return usage, nil
}
