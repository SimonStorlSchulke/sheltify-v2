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

  const submitInfoHtml = $derived(section.Content.SubmitInfo
    ? resolveLinkTargets(resolveTenantPlaceholders(section.Content.SubmitInfo, tenantConfig))
    : '');

  interface FormSubmissionData {
    Type: string;
    SenderMail: string;
    Text: string;
    SentTo: string;
  }

  let loading = $state(false);
  let submitted = $state(false);
  let isFormValid = $state(false);

  function validateForm() {
    const formElement = document.querySelector("form") as HTMLFormElement;
    isFormValid = formElement?.checkValidity() ?? true;
  }

  async function handleSubmit() {
    const formElement = document.querySelector("form") as HTMLFormElement;
    const formData = new FormData(formElement);
    loading = true;
    const senderMail = (formData.get("email") || formData.get("Email") || "") as string;

    // Build HTML summary of all form inputs
    let htmlSummary = `<h2>${section.Content.Name}</h2>`;

    htmlSummary += `<strong>Absender</strong><br><span>${senderMail || ' - '}</span><br><br>`;

    for (const input of section.Content.Inputs) {
      const value = formData.get(input.Label);
      htmlSummary += `<strong>${input.Label}</strong><br><span>${value || ' - '}</span><br><br>`;
    }

    // Get email from form

    const forwardMails = section.Content.ForwardToEmails.join(",");

    // Create the submission object
    const submissionData: FormSubmissionData = {
      Type: section.Content.Name,
      SenderMail: senderMail,
      Text: htmlSummary,
      SentTo: forwardMails,
    };

    console.log("Form Submission Data:", submissionData);

    fetch(submitUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(submissionData),
    })
      .then((response) => {
        if (!response.ok) {
          throw new Error("Network response was not ok");
        }
      })
      .then((data) => {
        console.log("Form submitted successfully:", data);
        submitted = true;
        formElement.reset();
      })
      .catch((error) => {
        console.error("There was a problem with the fetch operation:", error);
        alert("Fehler beim Abschicken des Formulars - bitte schreiben Sie uns eine E-Mail.");
      });
  }
</script>

<form>
  <div class="sui flex-y gap-2">

  <div class="form-group">
    <label for="email">E-Mail <span class="required">*</span></label><br>
    <input type="email" id="email" name="email" required onchange={validateForm} />
  </div>

    {#each section.Content.Inputs as input}
    <div class="form-group">
      <label for={input.Label}>{input.Label}{#if input.Required} <span class="required">*</span>{/if}</label>
      <br>
      
      {#if input.Type === 'textarea'}
      <textarea id={input.Label} name={input.Label} required={input.Required} onchange={validateForm}></textarea>
      {:else if input.Type === 'checkbox'}
      <input type="checkbox" id={input.Label} name={input.Label} required={input.Required} onchange={validateForm} />
      {:else if input.Type === 'radio'}
      {#each input.RadioOptions as option}
        <div class="radio-option sui ml-2 flex-x">
          <input type="radio" id={`${input.Label}-${option}`} name={input.Label} value={option} required={input.Required} onchange={validateForm} />
          <label for={`${input.Label}-${option}`}>{option}</label>
        </div>
      {/each}
      {:else}
      <input type={input.Type} id={input.Label} name={input.Label} required={input.Required} onchange={validateForm} />
      {/if}
      
    </div>
    {/each}
  </div>
  <br>

    {#if submitInfoHtml}
      <div class="submit-info section-text">{@html submitInfoHtml}</div>
    {/if}

    {#if !submitted}
      
      <button class="primary" class:loading={loading} type="button" onclick={handleSubmit} disabled={!isFormValid || loading}>{section.Content.SubmitButtonText || "Abschicken"}</button>
      {#if !isFormValid}
        <span class="required-info">Alle mit <span class="required">*</span> markierten Felder müssen ausgefüllt werden</span>
      {/if}
    {:else}
      <p class="after-submit">{section.Content.AfterSubmitText || 'Vielen Dank für Ihre Einsendung'}</p>
    {/if}

</form>
