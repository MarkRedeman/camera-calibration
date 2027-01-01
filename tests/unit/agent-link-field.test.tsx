import { expect, test, rs } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AgentLinkField, publishedAssetUrl } from '@/features/home/AgentLinkField';

test('publishedAssetUrl resolves assets next to the app for root and subpath deployments', () => {
  expect(publishedAssetUrl('llms.txt', 'http://localhost:3000/')).toBe('http://localhost:3000/llms.txt');
  expect(publishedAssetUrl('llms.txt', 'https://example.com/sub/')).toBe('https://example.com/sub/llms.txt');
  expect(publishedAssetUrl('skills/camera-calibration-lab/SKILL.md', 'https://example.com/sub/')).toBe(
    'https://example.com/sub/skills/camera-calibration-lab/SKILL.md',
  );
  // Query strings, hashes and a filename on the page URL do not leak into asset links.
  expect(publishedAssetUrl('llms.txt', 'https://example.com/sub/index.html?view=home#top')).toBe(
    'https://example.com/sub/llms.txt',
  );
  expect(publishedAssetUrl('llms.txt', 'https://example.com/sub/?view=home#top')).toBe(
    'https://example.com/sub/llms.txt',
  );
});

test('AgentLinkField shows one llms.txt link resolved from the current location', () => {
  render(<AgentLinkField />);

  const url = `${window.location.origin}/llms.txt`;
  expect(screen.getByText(url).textContent).toBe(url);
  const link = screen.getByRole('link', { name: 'Open llms.txt' });
  expect(link.getAttribute('href')).toBe(url);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(screen.getByRole('button', { name: 'Copy llms.txt URL' })).toBeTruthy();
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

test('copy button writes the displayed URL and announces confirmation', async () => {
  const user = userEvent.setup();
  const writeText = rs.fn(async (_text: string) => {});
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  try {
    render(<AgentLinkField />);
    const button = screen.getByRole('button', { name: 'Copy llms.txt URL' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/llms.txt`);
    expect((await screen.findByText('URL copied to clipboard.')).textContent).toBe('URL copied to clipboard.');
    expect(button.textContent).toContain('Copied');
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});

test('copy button reports a failure when clipboard access is blocked', async () => {
  const user = userEvent.setup();
  const writeText = rs.fn(async (_text: string) => {
    throw new Error('Clipboard blocked');
  });
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  try {
    render(<AgentLinkField />);
    const button = screen.getByRole('button', { name: 'Copy llms.txt URL' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/llms.txt`);
    expect((await screen.findByText('Copy failed — select the URL instead.')).textContent).toBe(
      'Copy failed — select the URL instead.',
    );
    expect(button.textContent).toContain('Copy');
    expect(button.textContent).not.toContain('Copied');
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});
