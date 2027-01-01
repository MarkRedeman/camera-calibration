import Prism from 'prismjs';
import 'prismjs/components/prism-python';
import 'prismjs/components/prism-c';
import 'prismjs/components/prism-cpp';
import 'prismjs/components/prism-typescript';
import type { SnippetLanguage } from './snippets';

const GRAMMARS: Record<SnippetLanguage, string> = {
  python: 'python',
  typescript: 'typescript',
  cpp: 'cpp',
};

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Highlight a generated calibration snippet as HTML. Input is escaped by Prism before tokenising. */
export function highlightSnippet(code: string, language: SnippetLanguage): string {
  const name = GRAMMARS[language];
  const grammar = Prism.languages[name];
  if (!grammar) return escapeHtml(code);
  return Prism.highlight(code, grammar, name);
}
