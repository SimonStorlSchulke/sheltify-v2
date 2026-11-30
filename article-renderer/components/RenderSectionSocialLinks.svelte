<svelte:options
  customElement={{
    tag: "section-social-links",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionSocialLinks } from "sheltify-lib/article-types";
  import type { CmsTenantConfiguration } from "sheltify-lib/cms-types";
  import { getSocialLinks } from "../social-links";

  let {section, tenantConfig}: { section: SectionSocialLinks, tenantConfig?: CmsTenantConfiguration } = $props();

  const links = $derived(getSocialLinks(tenantConfig, section.Content?.HiddenLinks));
</script>

<div class="social-links sui flex-x wrap">
  {#each links as link}
    <a href={link.href} target="_blank" rel="noopener" aria-label={link.label} title={link.label}>{@html link.icon}</a>
  {/each}
</div>
