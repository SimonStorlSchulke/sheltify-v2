<svelte:options
  customElement={{
    tag: "section-special-snhg-drei-spalten",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSpecial } from "sheltify-lib/article-types";
  import type { CmsAnimal, CmsImage, CmsTenantConfiguration } from "sheltify-lib/cms-types";
  import { getImageDimensions, isSvgImage } from 'sheltify-lib/image-utils';
  import { resolveTenantPlaceholders } from "sheltify-lib/tenant-placeholders";
  import { linkTargetAttributes, resolveLinkTargets } from "sheltify-lib/link-targets";
  import { getImageSrc, resolveAnimalLinks } from '../../../util';
  import { getPropValue } from '../special-section-utils';

  let { section, tenantConfig }: {
    section: SectionSpecial,
    tenantConfig?: CmsTenantConfiguration,
  } = $props();

  type Column = {
    icon?: CmsImage,
    color?: string,
    image?: CmsImage,
    html: string,
    buttonText: string,
    buttonLink: string,
    lightText: boolean,
  };

  function isDarkColor(hex: string): boolean {
    const match = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex);
    if (!match) return false;
    const [r, g, b] = match.slice(1).map(channel => parseInt(channel, 16));
    return (0.299 * r + 0.587 * g + 0.114 * b) < 150;
  }

  const allAnimalsByArticle = $derived(section.TempData?.allAnimalsByArticle as Record<string, CmsAnimal[]> | undefined);

  function hasText(html: string): boolean {
    return html.replace(/<[^>]*>|&nbsp;/g, '').trim().length > 0;
  }

  const columns: Column[] = $derived([1, 2, 3, 4].map(number => {
    const prefix = `Spalte ${number}`;
    const color = getPropValue<string>(section, `${prefix} Hintergrundfarbe`) || undefined;
    const image = getPropValue<CmsImage>(section, `${prefix} Hintergrundbild`) || undefined;
    const rawHtml = getPropValue<string>(section, `${prefix} Text`) ?? '';
    return {
      icon: getPropValue<CmsImage>(section, `${prefix} Icon`) || undefined,
      color,
      image,
      html: resolveLinkTargets(resolveTenantPlaceholders(resolveAnimalLinks(rawHtml, allAnimalsByArticle), tenantConfig)),
      buttonText: getPropValue<string>(section, `${prefix} Button Text`)?.trim() ?? '',
      buttonLink: getPropValue<string>(section, `${prefix} Button Link`)?.trim() ?? '',
      lightText: !!image || (!!color && isDarkColor(color)),
    };
  }).filter(column => column.icon || column.image || hasText(column.html) || column.buttonText));
</script>

{#if columns.length}
  <div class="drei-spalten-container">
    <div class="drei-spalten" class:four-columns={columns.length > 3} style:--drei-spalten-count={columns.length}>
      {#each columns as column}
        <div
          class="drei-spalten-column"
          class:has-color={!!column.color}
          class:has-image={!!column.image}
          class:light-text={column.lightText}
          style:--drei-spalten-column-bg={column.color ?? null}
        >
          {#if column.image}
            <img class="drei-spalten-background" src={getImageSrc(column.image, 'large')} alt="" loading="lazy" />
          {/if}
          {#if column.icon && isSvgImage(column.icon)}
            <!-- masked instead of an img, so the icon takes the text color -->
            <span
              class="drei-spalten-icon svg-icon"
              role="presentation"
              style:mask-image="url({getImageSrc(column.icon, 'small')})"
              style:-webkit-mask-image="url({getImageSrc(column.icon, 'small')})"
              style:aspect-ratio={column.icon.Width && column.icon.Height ? `${column.icon.Width} / ${column.icon.Height}` : null}
            ></span>
          {:else if column.icon}
            <img
              class="drei-spalten-icon"
              src={getImageSrc(column.icon, 'small')}
              {...getImageDimensions(column.icon, 'small') ?? {}}
              alt=""
              loading="lazy"
            />
          {/if}
          <div class="drei-spalten-text section-text">{@html column.html}</div>
          {#if column.buttonText}
            <a
              class="article-button drei-spalten-button"
              class:primary={!!column.image}
              class:secondary={!column.image}
              href={column.buttonLink || undefined}
              {...linkTargetAttributes(column.buttonLink)}
            >{column.buttonText}</a>
          {/if}
        </div>
      {/each}
    </div>
  </div>
{/if}
