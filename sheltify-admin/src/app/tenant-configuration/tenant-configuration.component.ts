import { Component, inject, model, OnInit, signal, ChangeDetectionStrategy, DestroyRef } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { AskSaveService } from '@app/services/ask-save.service';
import { firstValueFrom } from 'rxjs';
import { CmsTenantConfiguration } from 'sheltify-lib/cms-types';
import { CheckboxInputComponent } from '@app/forms/checkbox-input/checkbox-input.component';
import { ImagePickerSingleComponent } from '@app/forms/image-picker-single/image-picker-single.component';
import { TextInputComponent } from '@app/forms/text-input/text-input.component';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { TenantConfigurationService } from '@app/services/tenant-configuration.service';

@Component({
  selector: 'app-tenant-configuration',
  imports: [
    FormsModule,
    TextInputComponent,
    ImagePickerSingleComponent,
    CheckboxInputComponent
  ],
  templateUrl: './tenant-configuration.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrl: './tenant-configuration.component.scss',
})
export class TenantConfigurationComponent implements OnInit {
  readonly isReadonly = inject(AuthService).isReadonly;
  private cmsRequestService = inject(CmsRequestService);
  private tenantConfigurationService = inject(TenantConfigurationService);
  protected askSaveService = inject(AskSaveService);

  options = model<CmsTenantConfiguration | undefined>(undefined);
  isSuperAdmin = inject(AuthService).isSuperAdmin;

  constructor() {
    this.askSaveService.registerSaveHandler(() => this.save(), inject(DestroyRef));
  }

  async ngOnInit() {
    try {
      const options = await firstValueFrom(this.cmsRequestService.getTenantConfiguration());
      this.options.set(options);
    } catch (error) {
      // Only a missing configuration may be replaced: after any other error, saving would overwrite the existing one.
      if (!(error instanceof HttpErrorResponse) || error.status !== 404) return;
      this.options.set({
        ID: '',
        InternalNote: '',
        Name: '',
        SiteUrl: '',
        Address: '',
        Chairmanship: '',
        CmsShowAnimalKindSelector: true,
        DefaultAnimalKind: '',
        Email: '',
        IBAN: '',
        LinkFacebook: '',
        LinkInstagram: '',
        LinkPaypal: '',
        LinkTiktok: '',
        LinkYoutube: '',
        PhoneNumber: '',
        AnimalKinds: '',
        AnimalStati: '',
        BlogCategories: '',
        AllowedFormRecipients: '',
        AnimalFeatureWhere: true,
        AnimalFeaturePatrons: true,
        AnimalFeatureRace: true,
        AnimalFeatureNoAdoption: true,
        AnimalShowUpdatesForDays: 1,
        NeedsRebuild: true,
      });
    }
  }

  async save(): Promise<boolean> {
    try {
      await firstValueFrom(this.cmsRequestService.saveTenantConfiguration(this.options()!));
    } catch {
      return false;
    }
    this.tenantConfigurationService.reloadConfig();
    this.askSaveService.clean();
    return true;
  }
}
