import { expect, test } from '@rstest/core';
import { highlightSnippet } from '@/lib/calibration/highlight';

test('highlights Python, TypeScript and C++ and escapes HTML in the input', () => {
  const python = highlightSnippet('import cv2\n# note\nname = "<tag>"', 'python');
  expect(python).toContain('<span class="token keyword">import</span>');
  expect(python).toContain('<span class="token comment"># note</span>');
  expect(python).toContain('<span class="token string">"&lt;tag>"</span>');
  expect(python).not.toContain('<tag>');

  const typescript = highlightSnippet('declare const K: number;\n// note\nconst a = 1;', 'typescript');
  expect(typescript).toContain('<span class="token keyword">const</span>');
  expect(typescript).toContain('<span class="token comment">// note</span>');
  expect(typescript).toContain('<span class="token number">1</span>');

  const cpp = highlightSnippet('#include <iostream>\nint main() { return 0; } // note', 'cpp');
  expect(cpp).toContain('<span class="token keyword">int</span>');
  expect(cpp).toContain('<span class="token keyword">return</span>');
  expect(cpp).toContain('<span class="token number">0</span>');
  expect(cpp).toContain('<span class="token comment">// note</span>');
  expect(cpp).toContain('&lt;iostream>');
});
