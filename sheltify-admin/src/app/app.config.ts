import { ApplicationConfig, provideZoneChangeDetection, importProvidersFrom, provideAppInitializer, inject } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHighlightOptions } from 'ngx-highlightjs';

import { routes } from './app.routes';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { NgxEditorModule } from 'ngx-editor';
import { sessionInterceptor } from './services/session.interceptor';
import { SessionService } from './services/session.service';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({eventCoalescing: true}),
    provideRouter(routes),
    provideHttpClient(withXhr(), withInterceptors([sessionInterceptor])),
    provideAppInitializer(() => {
      inject(SessionService);
    }),
    provideHighlightOptions({
      coreLibraryLoader: () => import('highlight.js/lib/core'),
      lineNumbersLoader: () => import('ngx-highlightjs/line-numbers'), // Optional, add line numbers if needed
      languages: {
        html: () => import('highlight.js/lib/languages/xml.js'),
      },
    }),
    provideAnimations(),
    importProvidersFrom(NgxEditorModule.forRoot({
      locals: {
        bold: 'Fett',
        italic: 'Kursiv',
        underline: 'Unterstrichen',
        strike: 'Durchgestrichen',
        blockquote: 'Zitat',
        bullet_list: 'Liste',
        ordered_list: 'Geordnete Liste',
        heading: 'Überschrift',
        h1: 'Überschrift 1',
        h2: 'Überschrift 2',
        h3: 'Überschrift 3',
        h4: 'Überschrift 4',
        h5: 'Überschrift 5',
        h6: 'Überschrift 6',
        align_left: 'Linksbündig',
        align_center: 'Zentriert',
        align_right: 'Rechtsbündig',
        align_justify: 'Blocksatz',
        text_color: 'Farbe',
        background_color: 'Hintergrundfarbe',
        horizontal_rule: 'Trennlinie',
        format_clear: 'Formatierung entfernen',
        insertLink: 'Link einfügen',
        removeLink: 'Link entfernen',
        insertImage: 'Bild einfügen',
        indent: 'Einzug vergrößern',
        outdent: 'Einzug verkleinern',
        superscript: 'Hochgestellt',
        subscript: 'Tiefgestellt',
        undo: 'Rückgängig',
        redo: 'Wiederholen',

        // pupups, forms, others...
        url: 'Linkziel',
        text: 'Linktext',
        insert: 'Einfügen',
        altText: 'Alternativtext',
        title: 'Titel',
        remove: 'Entfernen',
        enterValidUrl: 'Bitte eine gültige URL oder einen Pfad wie /hunde eingeben',
      },
    }))
  ]
};
