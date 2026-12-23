export type EditorLanguage =
  | 'json'
  | 'html'
  | 'css'
  | 'xml'
  | 'sql'
  | 'javascript'
  | 'markdown'
  | 'yaml';

export interface PaneLanguages {
  input: EditorLanguage | null;
  output: EditorLanguage | null;
}

const TOOL_LANGUAGES: Record<string, Partial<PaneLanguages>> = {
  'json-formatter': { input: 'json', output: 'json' },
  'json-flatten': { input: 'json', output: 'json' },
  'json-escape': { input: 'json', output: 'json' },
  'json-diff': { input: 'json', output: 'json' },
  'json-path-tester': { input: 'json', output: 'json' },
  'json-schema': { input: 'json', output: 'json' },
  'json-to-typescript': { input: 'json', output: 'javascript' },
  'json-to-sql': { input: 'json', output: 'sql' },
  'csv-to-sql': { output: 'sql' },
  'csv-to-json': { output: 'json' },
  'yaml-to-json': { input: 'yaml', output: 'json' },
  'yaml-json': { input: 'yaml', output: 'json' },
  'toml-json': { output: 'json' },
  'ini-json': { output: 'json' },
  'query-string': { output: 'json' },
  'sql-formatter': { input: 'sql', output: 'sql' },
  'sql-in-clause': { output: 'sql' },
  'xml-formatter': { input: 'xml', output: 'xml' },
  'html-formatter': { input: 'html', output: 'html' },
  'html-minifier': { input: 'html', output: 'html' },
  'html-entities': { input: 'html', output: 'html' },
  'html-to-markdown': { input: 'html', output: 'markdown' },
  'strip-html': { input: 'html' },
  'css-formatter': { input: 'css', output: 'css' },
  'css-minifier': { input: 'css', output: 'css' },
  'markdown-to-html': { input: 'markdown', output: 'html' },
  'markdown-formatter': { input: 'markdown', output: 'markdown' },
  'markdown-toc': { input: 'markdown', output: 'markdown' },
  'markdown-links': { input: 'markdown' },
  'svg-inspector': { input: 'xml', output: 'json' },
  'svg-optimizer': { input: 'xml', output: 'xml' },
  'jwt-inspector': { output: 'json' },
  'url-parser': { output: 'json' },
  'user-agent-inspector': { output: 'json' },
  'http-request-generator': { output: 'javascript' },
  'curl-converter': { output: 'javascript' },
  'mock-data-generator': { output: 'json' },
};

function languageFromExtension(ext?: string): EditorLanguage | null {
  switch ((ext ?? '').toLowerCase()) {
    case '.json':
      return 'json';
    case '.html':
    case '.htm':
      return 'html';
    case '.css':
      return 'css';
    case '.xml':
    case '.svg':
      return 'xml';
    case '.sql':
      return 'sql';
    case '.js':
    case '.ts':
    case '.jsx':
    case '.tsx':
      return 'javascript';
    case '.md':
    case '.markdown':
      return 'markdown';
    case '.yaml':
    case '.yml':
      return 'yaml';
    default:
      return null;
  }
}

export function inferPaneLanguages(
  toolId: string,
  outputExtension?: string,
): PaneLanguages {
  const mapped = TOOL_LANGUAGES[toolId];
  const extLang = languageFromExtension(outputExtension);
  if (mapped) {
    return {
      input: mapped.input ?? null,
      output: mapped.output ?? extLang,
    };
  }
  return {
    input: extLang,
    output: extLang,
  };
}

export function formatLanguageLabel(language: EditorLanguage): string {
  switch (language) {
    case 'json':
      return 'JSON';
    case 'html':
      return 'HTML';
    case 'css':
      return 'CSS';
    case 'xml':
      return 'XML';
    case 'sql':
      return 'SQL';
    case 'javascript':
      return 'JS/TS';
    case 'markdown':
      return 'Markdown';
    case 'yaml':
      return 'YAML';
  }
}
