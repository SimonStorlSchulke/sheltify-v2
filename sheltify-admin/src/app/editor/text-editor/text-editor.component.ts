import {
  ApplicationRef,
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  createComponent,
  DestroyRef,
  effect,
  ElementRef,
  EnvironmentInjector,
  inject,
  InjectionToken,
  model,
  NgZone,
  OnInit,
  output,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EditorView } from 'prosemirror-view';
import { toggleMark } from 'prosemirror-commands';
import { Plugin } from 'prosemirror-state';
import { Schema, MarkSpec, Mark, DOMOutputSpec } from 'prosemirror-model';
import { firstValueFrom } from 'rxjs';
import { ButtonLinkDialogComponent } from '@app/editor/text-editor/button-link-dialog/button-link-dialog.component';
import { AskSaveService } from '@app/services/ask-save.service';
import { AuthService } from '@app/services/auth.service';
import { CmsRequestService } from '@app/services/cms-request.service';
import { ModalService } from '@app/services/modal.service';
import { marks as defaultMarks, nodes as defaultNodes, Editor, NgxEditorModule, Toolbar } from 'ngx-editor';
import { AnimalPickerDialogComponent } from '@app/ui/animal-picker-dialog/animal-picker-dialog.component';
import { PageLinkPickerButtonComponent } from '@app/ui/page-link-picker-button/page-link-picker-button.component';
import { PageLink } from '@app/ui/page-link-picker-dialog/page-link-picker-dialog.component';
import { TENANT_PLACEHOLDER_FIELDS, TenantPlaceholderKey, tenantPlaceholder } from 'sheltify-lib/tenant-placeholders';

const myLink: MarkSpec = {
  attrs: {
    href: {},
    title: { default: null },
    class: { default: 'link' },
    rel: { default: null },
    // ID of the linked entity, e.g. the animal for animal links (class "animal-link"), which the
    // article-renderer turns into the link to the animal's article. Only declared attrs are kept by ProseMirror.
    dataId: { default: null },
  },
  inclusive: false,
  parseDOM: [
    {
      tag: "a[href]",
      getAttrs: (dom: Node | string): Record<string, any> | null => {
        if (!(dom instanceof HTMLElement)) return null;
        return {
          href: dom.getAttribute("href"),
          class: dom.getAttribute("class") ?? 'link',
          rel: dom.getAttribute("rel"),
          title: dom.getAttribute("title"),
          dataId: dom.getAttribute("dataId"),
        };
      },
    },
  ],
  toDOM: (mark: Mark, inline: boolean): DOMOutputSpec => {
    // null attributes are not rendered
    return ["a", mark.attrs, 0];
  },
};

/** ngx-editor's default link pattern, extended by internal links like "/Hunde" */
const linkValidationPattern = String.raw`^(?:(https?://)?([\da-z.-]+)\.([a-z.]{2,6})[/\w .-]*/??([^#\n\r]*)?#?([^\n\r]*)|mailto:.*@.*|/[^\n\r]*)$`;

type HeadingLevel = 1 | 2 | 3;

/** Heading levels the text editor offers. Article types without an H1 (e.g. animal articles) provide fewer. */
export const TEXT_EDITOR_HEADING_LEVELS = new InjectionToken<HeadingLevel[]>('TEXT_EDITOR_HEADING_LEVELS', {
  factory: () => [1, 2, 3],
});

const schema = new Schema({
  nodes: {
    ...defaultNodes,
  },
  marks: {
    ...defaultMarks,
    link: myLink,
  }
});

/**
 * Keeps "# " etc. as text where the heading level isn't offered. Must run before ngx-editor's
 * input rules, which turn "#" to "######" followed by a space into a heading of any level.
 */
function blockHeadingInputRules(allowedLevels: number[]): Plugin {
  return new Plugin({
    props: {
      handleTextInput(view, from, to, text) {
        if (text !== ' ') return false;
        const $from = view.state.doc.resolve(from);
        const textBefore = $from.parent.textBetween(0, $from.parentOffset, undefined, '\ufffc');
        if (!/^#{1,6}$/.test(textBefore) || allowedLevels.includes(textBefore.length)) return false;
        view.dispatch(view.state.tr.insertText(text, from, to));
        return true;
      },
    },
  });
}

@Component({
  selector: 'app-text-editor',
  imports: [
    NgxEditorModule,
    FormsModule
  ],
  templateUrl: './text-editor.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ['./text-editor.component.scss'],
})
export class TextEditorComponent implements OnInit {
  private modalService = inject(ModalService);
  private cmsRequestService = inject(CmsRequestService);
  private askSaveService = inject(AskSaveService);
  private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private destroyRef = inject(DestroyRef);
  private ngZone = inject(NgZone);
  private appRef = inject(ApplicationRef);
  private environmentInjector = inject(EnvironmentInjector);
  readonly isReadonly = inject(AuthService).isReadonly;

  private readonly linkPopupPickers = new Map<HTMLInputElement, ComponentRef<PageLinkPickerButtonComponent>>();

  editor: Editor;

  readonly tenantPlaceholderFields = TENANT_PLACEHOLDER_FIELDS;

  htmlModel = model<string>('');
  html: string = "";
  htmlInput = output<string>();

  private readonly headingLevels = inject(TEXT_EDITOR_HEADING_LEVELS);

  toolbar: Toolbar = [
    ['bold', 'italic'],
    ['underline', 'strike'],
    // ['ordered_list', 'bullet_list'],
    [{ heading: this.headingLevels.map(level => `h${level}` as const) }],
    [{ link: { showOpenInNewTab: false } }],
    ['text_color'],
    ['align_left', 'align_center', 'align_right', 'align_justify'],
  ];

  constructor() {
    const plainTextOnlyPaste = new Plugin({
      props: {
        transformPastedHTML(html: string): string {
          const doc = new DOMParser().parseFromString(html, "text/html");
          // the result is parsed as html again, so characters like "<" have to stay escaped
          doc.body.textContent = doc.body.textContent;
          return doc.body.innerHTML;
        }
      }
    });

    const readonlyUser = this.isReadonly();
    const notEditable = new Plugin({
      props: {
        editable: () => !readonlyUser,
      }
    });

    this.editor = new Editor({
      content: '',
      schema,
      plugins: [
        plainTextOnlyPaste,
        notEditable,
      ],
      history: true,
      keyboardShortcuts: true,
      inputRules: true,
      linkValidationPattern,
    });
    const state = this.editor.view.state;
    this.editor.view.updateState(state.reconfigure({
      plugins: [blockHeadingInputRules(this.headingLevels), ...state.plugins],
    }));

    this.observeLinkPopup();
  }

  /**
   * Puts a page picker button into the URL input of ngx-editor's link popup. ngx-editor offers no
   * way to extend the popup and creates it anew on every open, so it is watched for in the DOM.
   */
  private observeLinkPopup() {
    const host = this.elementRef.nativeElement;
    const observer = this.ngZone.runOutsideAngular(() => {
      const observer = new MutationObserver(() => {
        const urlInputs = [...host.querySelectorAll<HTMLInputElement>('.NgxEditor__Popup input[type=url]')];
        const hasRemoved = [...this.linkPopupPickers.keys()].some(input => !input.isConnected);
        const added = urlInputs.filter(input => !this.linkPopupPickers.has(input));
        if (hasRemoved || added.length) {
          this.ngZone.run(() => this.syncLinkPopupPickers(added));
        }
      });
      observer.observe(host, { childList: true, subtree: true });
      return observer;
    });

    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      this.linkPopupPickers.forEach(ref => ref.destroy());
    });
  }

  private syncLinkPopupPickers(addedUrlInputs: HTMLInputElement[]) {
    for (const [input, ref] of this.linkPopupPickers) {
      if (!input.isConnected) {
        ref.destroy();
        this.linkPopupPickers.delete(input);
      }
    }

    for (const input of addedUrlInputs) {
      const wrapper = document.createElement('div');
      wrapper.className = 'input-with-suffix';
      input.replaceWith(wrapper);
      wrapper.appendChild(input);

      const ref = createComponent(PageLinkPickerButtonComponent, { environmentInjector: this.environmentInjector });
      ref.location.nativeElement.setAttribute('inputSuffix', '');
      wrapper.appendChild(ref.location.nativeElement);
      this.appRef.attachView(ref.hostView);
      ref.instance.picked.subscribe(pageLink => this.fillLinkPopup(input, pageLink));
      this.linkPopupPickers.set(input, ref);
    }
  }

  /** Fills the link popup's form; ngx-editor's form controls pick up values through input events. */
  private fillLinkPopup(urlInput: HTMLInputElement, pageLink: PageLink) {
    const setValue = (input: HTMLInputElement, value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };

    setValue(urlInput, pageLink.href);
    const textInput = urlInput.form?.querySelector<HTMLInputElement>('input[type=text]');
    if (textInput && !textInput.disabled && !textInput.value) {
      setValue(textInput, pageLink.title);
    }
    urlInput.focus();
  }

  ngOnInit() {
    this.html = this.htmlModel();
  }

  // The component may be reused for a different section (e.g. after switching pages),
  // so the editor content has to follow the model, not only its initial value.
  private readonly syncHtmlFromModel = effect(() => {
    const html = this.htmlModel();
    if (html !== this.html) {
      this.html = html;
    }
  });

  async addButtonLink(event: MouseEvent) {
    event.preventDefault();
    const data = await this.modalService.openFinishable(ButtonLinkDialogComponent);
    if (!data || !data.url) return;

    const view: EditorView = this.editor.view;

    toggleMark(view.state.schema.marks['link'], {
      href: data.url,
      class: `article-button ${data.buttonTye}`,
    })(view.state, view.dispatch);

    view.focus();
  }

  async addAnimalLink(event: MouseEvent) {
    event.preventDefault();
    const animal = await this.modalService.openFinishable(AnimalPickerDialogComponent, {
      animals : (await firstValueFrom(this.cmsRequestService.getPublishedAnimals())),
    });
    if (!animal) return;

    const view: EditorView = this.editor.view;


    toggleMark(view.state.schema.marks['link'], {
      href: '', // filled in by the article-renderer (resolveAnimalLinks)
      class: `link animal-link`,
      dataId: animal.ID,
      title: animal.Name,
    })(view.state, view.dispatch);


    view.focus();
  }

  /** Inserts a placeholder like "{{Address}}" at the cursor, which the article-renderer replaces with the tenant configuration value. */
  insertTenantPlaceholder(select: HTMLSelectElement) {
    const key = select.value as TenantPlaceholderKey;
    select.value = '';
    if (!key) return;

    const view: EditorView = this.editor.view;
    view.dispatch(view.state.tr.insertText(tenantPlaceholder(key)));
    view.focus();
    this.markDirty();
  }

  onChange(value: string) {
    this.html = value;
    this.htmlModel.set(value);
    this.htmlInput.emit(value);
  }

  markDirty() {
    this.askSaveService.markDirty();
  };

}
