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
  expect(publishedAssetUrl('skills/camera-calibration-lab/SKILL.md', 'https://example.com/sub/index.html?view=home#top')).toBe(
    'https://example.com/sub/skills/camera-calibration-lab/SKILL.md',
  );
  expect(publishedAssetUrl('llms.txt', 'https://example.com/sub/?view=home#top')).toBe(
    'https://example.com/sub/llms.txt',
  );
});

test('AgentLinkField shows one prompt linking to the published skill from the current location', () => {
  render(<AgentLinkField />);

  const skillUrl = `${window.location.origin}/skills/camera-calibration-lab/SKILL.md`;
  const prompt = `Read the Camera Calibration Lab skill at ${skillUrl} and use it to help me calibrate my camera.`;
  expect(screen.getByText(prompt).textContent).toBe(prompt);
  const link = screen.getByRole('link', { name: prompt });
  expect(link.getAttribute('href')).toBe(skillUrl);
  expect(link.getAttribute('target')).toBe('_blank');
  expect(link.getAttribute('title')).toBe(prompt);
  expect(screen.getByRole('button', { name: 'Copy agent prompt' })).toBeTruthy();
  expect(screen.getAllByRole('link')).toHaveLength(1);
});

test('copy button writes the prompt and announces confirmation', async () => {
  const user = userEvent.setup();
  const writeText = rs.fn(async (_text: string) => {});
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  try {
    render(<AgentLinkField />);
    const prompt = `Read the Camera Calibration Lab skill at ${window.location.origin}/skills/camera-calibration-lab/SKILL.md and use it to help me calibrate my camera.`;
    const button = screen.getByRole('button', { name: 'Copy agent prompt' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText).toHaveBeenCalledWith(prompt);
    expect((await screen.findByText('Prompt copied to clipboard.')).textContent).toBe('Prompt copied to clipboard.');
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
    const prompt = `Read the Camera Calibration Lab skill at ${window.location.origin}/skills/camera-calibration-lab/SKILL.md and use it to help me calibrate my camera.`;
    const button = screen.getByRole('button', { name: 'Copy agent prompt' });
    await user.click(button);

    expect(writeText).toHaveBeenCalledWith(prompt);
    expect((await screen.findByText('Copy failed — select the prompt instead.')).textContent).toBe(
      'Copy failed — select the prompt instead.',
    );
    expect(button.textContent).toContain('Copy');
    expect(button.textContent).not.toContain('Copied');
  } finally {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else delete (navigator as { clipboard?: unknown }).clipboard;
  }
});
