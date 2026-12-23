import type { ToolModule, ToolOptions, TransformResult } from './types';

export const LOREM_WORDS: readonly string[] = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing',
  'elit', 'sed', 'do', 'eiusmod', 'tempor', 'incididunt', 'ut', 'labore',
  'et', 'dolore', 'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis',
  'nostrud', 'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex',
  'ea', 'commodo', 'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit',
  'voluptate', 'velit', 'esse', 'cillum', 'eu', 'fugiat', 'nulla', 'pariatur',
  'excepteur', 'sint', 'occaecat', 'cupidatat', 'non', 'proident', 'sunt',
  'culpa', 'qui', 'officia', 'deserunt', 'mollit', 'anim', 'id', 'est',
  'laborum', 'perspiciatis', 'unde', 'omnis', 'iste', 'natus', 'error',
  'voluptatem', 'accusantium', 'doloremque', 'laudantium', 'totam', 'rem',
  'aperiam', 'eaque', 'ab', 'illo', 'inventore', 'veritatis', 'quasi',
  'architecto', 'beatae', 'vitae', 'dicta', 'explicabo', 'nemo', 'ipsam',
  'quia', 'quibusdam', 'aut', 'fugit', 'sed', 'quia', 'consequuntur', 'magni',
  'dolores', 'eos', 'ratione', 'sequi', 'nesciunt', 'neque', 'porro',
  'quisquam', 'numquam', 'eius', 'modi', 'tempora', 'incidunt', 'magnam',
  'quaerat', 'voluptatem', 'enim', 'minima', 'veniam', 'nostrum', 'exercitationem',
  'ullam', 'corporis', 'suscipit', 'laboriosam', 'aliquid', 'ex', 'ea', 'commodi',
  'consequatur', 'quis', 'autem', 'vel', 'eum', 'iure', 'reprehenderit',
  'qui', 'in', 'ea', 'voluptate', 'velit', 'esse', 'quam', 'nihil', 'molestiae',
  'consequatur', 'vel', 'illum', 'qui', 'dolorem', 'eum', 'fugiat', 'quo',
  'voluptas', 'nulla', 'pariatur', 'at', 'vero', 'eos', 'et', 'accusamus',
  'iusto', 'odio', 'dignissimos', 'ducimus', 'qui', 'blanditiis', 'praesentium',
  'voluptatum', 'deleniti', 'atque', 'corrupti', 'quos', 'dolores', 'et',
  'quas', 'molestias', 'excepturi', 'sint', 'obcaecati', 'cupiditate',
  'non', 'provident', 'similique', 'sunt', 'culpa', 'qui', 'officia',
  'deserunt', 'mollitia', 'animi', 'id', 'est', 'laborum', 'et', 'dolorum',
  'fuga', 'et', 'harum', 'quidem', 'rerum', 'facilis', 'est', 'et', 'expedita',
  'distinctio', 'nam', 'libero', 'tempore', 'cum', 'soluta', 'nobis', 'est',
  'eligendi', 'optio', 'cumque', 'nihil', 'impedit', 'quo', 'minus', 'id',
  'quod', 'maxime', 'placeat', 'facere', 'possimus', 'omnis', 'voluptas',
  'assumenda', 'est', 'omnis', 'dolor', 'repellendus', 'temporibus', 'autem',
  'quibusdam', 'et', 'aut', 'consequatur', 'aut', 'perferendis', 'doloribus',
  'asperiores', 'repellat',
];

function pickWord(): string {
  return LOREM_WORDS[Math.floor(Math.random() * LOREM_WORDS.length)];
}

function pickWords(count: number): string[] {
  return Array.from({ length: count }, pickWord);
}

function sentence(): string {
  const count = 5 + Math.floor(Math.random() * 10); // 5-14 words
  const words = pickWords(count);
  words[0] = words[0].charAt(0).toUpperCase() + words[0].slice(1);
  return `${words.join(' ')}.`;
}

function paragraph(): string {
  const count = 4 + Math.floor(Math.random() * 4); // 4-7 sentences
  return Array.from({ length: count }, sentence).join(' ');
}

const MAX_COUNT = 1000;

export function generateLorem(
  _input: string,
  options: ToolOptions,
): TransformResult {
  const mode = String(options.mode ?? 'paragraphs');
  const requested = Math.floor(Number(options.count ?? 3));
  const warnings: string[] = [];
  let count = Number.isNaN(requested) ? 3 : requested;
  if (count < 1 || count > MAX_COUNT) {
    count = Math.max(1, Math.min(MAX_COUNT, count));
    warnings.push(`Count clamped to ${count} (allowed range 1-${MAX_COUNT}).`);
  }

  let output: string;
  if (mode === 'words') {
    output = pickWords(count).join(' ');
  } else if (mode === 'sentences') {
    output = Array.from({ length: count }, sentence).join(' ');
  } else {
    output = Array.from({ length: count }, paragraph).join('\n\n');
  }
  return { status: 'ok', output, ...(warnings.length > 0 ? { warnings } : {}) };
}

const tool: ToolModule = {
  id: 'lorem-generator',
  name: 'Lorem Ipsum Generator',
  category: 'Generate',
  description: 'Generate placeholder lorem ipsum paragraphs, sentences, or words.',
  keywords: ['lorem', 'ipsum', 'placeholder', 'dummy', 'text'],
  sample: 'Generate placeholder text',
  outputExtension: '.txt',
  options: [
    {
      key: 'mode',
      label: 'Mode',
      kind: 'select',
      choices: [
        { value: 'paragraphs', label: 'Paragraphs' },
        { value: 'sentences', label: 'Sentences' },
        { value: 'words', label: 'Words' },
      ],
      default: 'paragraphs',
    },
    { key: 'count', label: 'Count', kind: 'number', default: 3 },
  ],
  transform: generateLorem,
};

export default tool;
