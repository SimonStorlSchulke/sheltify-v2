<svelte:options
  customElement={{
    tag: "section-file",
    shadow: "none",
  }}
/>


<script lang="ts">
  import { config } from '../config';
  import { downloadFile, getDownloadTitle } from '../util';
  import type { SectionFile } from "sheltify-lib/article-types";

  const iconsUrl = config.staticUrl + 'icons';
  let {section}: { section: SectionFile } = $props();


  function getFileIcon(fileName: string) {
    const extension = (fileName.split('.').pop() ?? '').toLowerCase();

    switch (extension) {
      case 'png':
      case 'jpg':
      case 'jpeg':
      case 'webp':
      case 'svg':
        return `${iconsUrl}/file-image.svg`;
      case 'exe':
      case 'msi':
        return `${iconsUrl}/file-executable.svg`;
      case 'pdf':
      case 'odt':
      case 'doc':
      case 'docx':
      case 'ppt':
      case 'pptx':
        return `${iconsUrl}/file-document.svg`;
      default:
        return `${iconsUrl}/file-other.svg`;
    }
  }

</script>

{#if section.Content.File}
  {@const file = section.Content.File}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div title="herunterladen" class="file sui flex-y ai-start gap-2" onclick={() => downloadFile(file)}>
    <div class="sui flex-x gap-2">
      <img src={getFileIcon(file.OriginalFileName)} alt="">
      <div class="file-text sui flex-y gap-2 ai-start">
        <div class="sui flex-y ai-start">
          <b>{file.Title}</b>
          <span>{file.Description}</span>
          <span>{section.Content.Text}</span>
          <i>{getDownloadTitle(file)}</i>
        </div>
      </div>
    </div>
    <button class="primary sm">Herunterladen</button>
  </div>
{:else}
  <div>Datei nicht gefunden</div>
{/if}
