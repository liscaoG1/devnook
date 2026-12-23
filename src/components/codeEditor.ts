import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { searchKeymap, highlightSelectionMatches } from '@codemirror/search';
import { EditorState, type Extension } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import type { EditorLanguage } from './editorLanguage';

async function loadLanguageExtension(language: EditorLanguage): Promise<Extension> {
  switch (language) {
    case 'json': {
      const { json } = await import('@codemirror/lang-json');
      return json();
    }
    case 'html': {
      const { html } = await import('@codemirror/lang-html');
      return html();
    }
    case 'css': {
      const { css } = await import('@codemirror/lang-css');
      return css();
    }
    case 'xml': {
      const { xml } = await import('@codemirror/lang-xml');
      return xml();
    }
    case 'sql': {
      const { sql } = await import('@codemirror/lang-sql');
      return sql();
    }
    case 'javascript': {
      const { javascript } = await import('@codemirror/lang-javascript');
      return javascript({ typescript: true });
    }
    case 'markdown': {
      const { markdown } = await import('@codemirror/lang-markdown');
      return markdown();
    }
    case 'yaml': {
      const { yaml } = await import('@codemirror/lang-yaml');
      return yaml();
    }
  }
}

const devnookTheme = EditorView.theme({
  '&': {
    backgroundColor: 'transparent',
    color: 'var(--jk-text)',
    fontFamily: 'var(--jk-mono)',
    fontSize: '13px',
    lineHeight: '1.55',
    minHeight: 'clamp(220px, 36vh, 400px)',
    maxHeight: '62vh',
    width: '100%',
  },
  '.cm-scroller': {
    overflow: 'auto',
    fontFamily: 'inherit',
    lineHeight: '1.55',
  },
  '.cm-content': {
    padding: '14px 0',
    caretColor: 'var(--jk-ink)',
  },
  '.cm-gutters': {
    backgroundColor: 'var(--jk-surface)',
    color: 'var(--jk-muted)',
    borderRight: '1px solid var(--jk-edge)',
    fontSize: '11.5px',
  },
  '.cm-activeLine': {
    backgroundColor: 'var(--jk-cm-active-line, rgba(128, 120, 100, 0.08))',
  },
  '.cm-activeLineGutter': {
    backgroundColor: 'var(--jk-cm-active-line, rgba(128, 120, 100, 0.12))',
    color: 'var(--jk-ink)',
  },
  '&.cm-focused': {
    outline: '2px solid var(--jk-focus)',
    outlineOffset: '-2px',
  },
  '.cm-selectionBackground, ::selection': {
    backgroundColor: 'var(--jk-cm-selection, rgba(243, 226, 154, 0.55))',
  },
  '.cm-foldPlaceholder': {
    backgroundColor: 'var(--jk-surface-2)',
    border: '1px solid var(--jk-edge)',
    color: 'var(--jk-muted)',
    borderRadius: '4px',
    padding: '0 4px',
  },
});

const devnookHighlight = HighlightStyle.define([
  { tag: tags.keyword, color: 'var(--jk-cm-keyword, #7c3aed)', fontWeight: '600' },
  { tag: [tags.name, tags.deleted, tags.character, tags.macroName], color: 'var(--jk-cm-name, #1e40af)' },
  { tag: [tags.propertyName], color: 'var(--jk-cm-prop, #0f766e)' },
  { tag: [tags.string, tags.inserted], color: 'var(--jk-cm-string, #166534)' },
  { tag: [tags.number, tags.bool, tags.null, tags.atom], color: 'var(--jk-cm-number, #b45309)' },
  { tag: [tags.comment, tags.meta], color: 'var(--jk-muted)', fontStyle: 'italic' },
  { tag: [tags.operator, tags.punctuation], color: 'var(--jk-ink)' },
  { tag: [tags.tagName], color: 'var(--jk-cm-tag, #9f1239)' },
  { tag: [tags.attributeName], color: 'var(--jk-cm-attr, #0f766e)' },
  { tag: [tags.heading], color: 'var(--jk-ink)', fontWeight: '700' },
  { tag: [tags.link, tags.url], color: 'var(--jk-cm-name, #1d4ed8)', textDecoration: 'underline' },
]);

export interface CodeEditorHandle {
  setValue(value: string): void;
  focus(): void;
  destroy(): void;
}

export interface CodeEditorOptions {
  container: HTMLElement;
  initialValue: string;
  language: EditorLanguage;
  readOnly?: boolean;
  label: string;
  onChange?: (value: string) => void;
}

/**
 * Lazily creates a CodeMirror 6 view styled with DevNook's CSS tokens.
 * Loaded on demand via dynamic import so CodeMirror stays completely out of
 * the initial app bundle.
 */
export async function createCodeEditor(
  options: CodeEditorOptions,
): Promise<CodeEditorHandle> {
  const languageExt = await loadLanguageExtension(options.language);
  let syncingFromHost = false;

  const extensions: Extension[] = [
    lineNumbers(),
    highlightActiveLineGutter(),
    foldGutter(),
    bracketMatching(),
    highlightSelectionMatches(),
    languageExt,
    syntaxHighlighting(devnookHighlight),
    devnookTheme,
    EditorView.contentAttributes.of({ 'aria-label': options.label }),
    keymap.of([...foldKeymap, ...searchKeymap, ...defaultKeymap, ...historyKeymap]),
  ];

  if (options.readOnly) {
    extensions.push(EditorState.readOnly.of(true), EditorView.editable.of(false));
  } else {
    extensions.push(
      history(),
      indentOnInput(),
      highlightActiveLine(),
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !syncingFromHost) {
          options.onChange?.(update.state.doc.toString());
        }
      }),
    );
  }

  const view = new EditorView({
    state: EditorState.create({
      doc: options.initialValue,
      extensions,
    }),
    parent: options.container,
  });

  return {
    setValue(value: string): void {
      const current = view.state.doc.toString();
      if (current === value) return;
      syncingFromHost = true;
      try {
        view.dispatch({
          changes: { from: 0, to: current.length, insert: value },
        });
      } finally {
        syncingFromHost = false;
      }
    },
    focus(): void {
      view.focus();
    },
    destroy(): void {
      view.destroy();
    },
  };
}
