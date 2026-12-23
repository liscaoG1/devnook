import type { ToolModule, ToolOptions, TransformResult } from './types';

const TEMPLATES: Record<string, { title: string; lines: string[] }> = {
  node: {
    title: 'Node',
    lines: ['node_modules/', 'dist/', '.env', '*.log', '.cache/'],
  },
  python: {
    title: 'Python',
    lines: ['__pycache__/', '*.py[cod]', '.venv/', 'venv/', '*.egg-info/'],
  },
  go: {
    title: 'Go',
    lines: ['*.exe', '*.test', 'vendor/', '/tmp/', '*.out'],
  },
  rust: {
    title: 'Rust',
    lines: ['target/', 'Cargo.lock', '**/*.rs.bk', '*.pdb'],
  },
  java: {
    title: 'Java',
    lines: ['*.class', 'target/', '.idea/', '*.iml', 'out/'],
  },
  unity: {
    title: 'Unity',
    lines: ['Library/', 'Temp/', 'Logs/', 'obj/', 'Build/'],
  },
  macos: {
    title: 'macOS',
    lines: ['.DS_Store', '.AppleDouble', '.LSOverride'],
  },
  windows: {
    title: 'Windows',
    lines: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/'],
  },
  linux: {
    title: 'Linux',
    lines: ['*~', '.fuse_hidden*', '.directory', '.Trash-*'],
  },
};

export function generateGitignore(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const sections: string[] = [];
  for (const [key, template] of Object.entries(TEMPLATES)) {
    if (options[key]) {
      sections.push(`# ${template.title}\n${template.lines.join('\n')}`);
    }
  }
  if (sections.length === 0) {
    return {
      status: 'error',
      error: { message: 'Select at least one template' },
    };
  }
  return { status: 'ok', output: sections.join('\n\n') };
}

const checkbox = (key: string, label: string, def: boolean) => ({
  key,
  label,
  kind: 'checkbox' as const,
  default: def,
});

const tool: ToolModule = {
  id: 'gitignore-generator',
  name: 'Gitignore Generator',
  category: 'Generate',
  description: 'Combine .gitignore templates for Node, Python, Go, Rust, and more.',
  keywords: ['gitignore', 'git', 'templates', 'node', 'python'],
  sample: 'Generate .gitignore',
  outputExtension: '.gitignore',
  options: [
    checkbox('node', 'Node', true),
    checkbox('python', 'Python', false),
    checkbox('go', 'Go', false),
    checkbox('rust', 'Rust', false),
    checkbox('java', 'Java', false),
    checkbox('unity', 'Unity', false),
    checkbox('macos', 'macOS', true),
    checkbox('windows', 'Windows', false),
    checkbox('linux', 'Linux', false),
  ],
  transform: generateGitignore,
};

export default tool;
