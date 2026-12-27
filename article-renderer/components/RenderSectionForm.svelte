<svelte:options
  customElement={{
    tag: "section-form",
    shadow: "none",
  }}
/>

<script lang="ts">
  import type { SectionForm } from "sheltify-lib/article-types";
  import type { CmsTenantConfiguration } from "sheltify-lib/cms-types";
  import { resolveTenantPlaceholders } from "sheltify-lib/tenant-placeholders";
  import { resolveLinkTargets } from "sheltify-lib/link-targets";

  let { section, submitUrl, tenantConfig }: {
    section: SectionForm;
    submitUrl: string;
    tenantConfig?: CmsTenantConfiguration;
  } = $props();

  /** Differs from the names of the inputs, which are their labels and may be "email" as well. */
  const emailName = '__sender-email';

  const submitInfoHtml = $derived(section.Content.SubmitInfo
    ? resolveLinkTargets(resolveTenantPlaceholders(section.Content.SubmitInfo, tenantConfig))
    : '');

  const idPrefix = $props.id();
  const inputId = (index: number, option?: number) => [idPrefix, index, option].filter(part => part !== undefined).join('-');

  let form: HTMLFormElement;
  let loading = $state(false);
  let submitted = $state(false);
  let isFormValid = $state(false);

  function validateForm() {
    isFormValid = form.checkValidity();
  }

  function escapeHtml(value: string): string {
    return value
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/\r?\n/g, '<br>');
  }

  function summaryEntry(label: string, value: string): string {
    return `<strong>${escapeHtml(label)}</strong><br><span>${escapeHtml(value) || ' - '}</span><br><br>`;
  }

  function readableValue(inputType: string, value: string): string {
    if (inputType === 'checkbox') return value ? 'Ja' : 'Nein';
    if (inputType === 'calendar') return value.split('-').reverse().join('.');
    return value;
  }

  async function handleSubmit(event: SubmitEvent) {
    event.preventDefault();
    // the preview in the cms has no submitUrl
    if (loading || !submitUrl) return;

    const formData = new FormData(form);
    const text = (name: string) => String(formData.get(name) ?? '').trim();
    const senderMail = text(emailName);

    const summary = [
      `<h2>${escapeHtml(section.Content.Name)}</h2>`,
      summaryEntry('Absender', senderMail),
      ...section.Content.Inputs.map(input => summaryEntry(input.Label, readableValue(input.Type, text(input.Label)))),
    ].join('');

    loading = true;
    try {
      const response = await fetch(submitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          Type: section.Content.Name,
          SenderMail: senderMail,
          Text: summary,
          SentTo: section.Content.ForwardToEmails.join(','),
        }),
      });
      if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
      submitted = true;
      form.reset();
    } catch (error) {
      console.error('Submitting the form failed:', error);
      alert('Fehler beim Abschicken des Formulars - bitte schreiben Sie uns eine E-Mail.');
    } finally {
      loading = false;
    }
  }
</script>

<form bind:this={form} oninput={validateForm} onsubmit={handleSubmit}>
  <div class="sui flex-y gap-2">

  <div class="form-group">
    <label for={idPrefix}>E-Mail <span class="required">*</span></label><br>
    <input type="email" id={idPrefix} name={emailName} autocomplete="email" required />
  </div>

    {#each section.Content.Inputs as input, index}
    <div class="form-group">
      <label for={inputId(index)}>{input.Label}{#if input.Required} <span class="required">*</span>{/if}</label>
      <br>
      
      {#if input.Type === 'textarea'}
      <textarea id={inputId(index)} name={input.Label} required={input.Required}></textarea>
      {:else if input.Type === 'checkbox'}
      <input type="checkbox" id={inputId(index)} name={input.Label} required={input.Required} />
      {:else if input.Type === 'radio'}
      {#each input.RadioOptions ?? [] as option, optionIndex}
        <div class="radio-option sui ml-2 flex-x">
          <input type="radio" id={inputId(index, optionIndex)} name={input.Label} value={option} required={input.Required} />
          <label for={inputId(index, optionIndex)}>{option}</label>
        </div>
      {/each}
      {:else}
      <input type={input.Type === 'calendar' ? 'date' : input.Type} id={inputId(index)} name={input.Label} required={input.Required} />
      {/if}
      
    </div>
    {/each}
  </div>
  <br>

    {#if submitInfoHtml}
      <div class="submit-info section-text">{@html submitInfoHtml}</div>
    {/if}

    {#if !submitted}
      
      <button class="primary" class:loading type="submit" disabled={!isFormValid || loading}>{section.Content.SubmitButtonText || "Abschicken"}</button>
      {#if !isFormValid}
        <span class="required-info">Alle mit <span class="required">*</span> markierten Felder müssen ausgefüllt werden</span>
      {/if}
    {:else}
      <p class="after-submit">{section.Content.AfterSubmitText || 'Vielen Dank für Ihre Einsendung'}</p>
    {/if}

</form>
