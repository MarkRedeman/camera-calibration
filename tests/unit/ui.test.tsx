import { expect, test, rs } from '@rstest/core';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Button, Metric } from '@/components/ui/primitives';

test('Button exposes its label, fires onClick and blocks clicks while loading', async () => {
  const user = userEvent.setup();
  const onClick = rs.fn();
  const { rerender } = render(
    <Button icon={<span aria-hidden>+</span>} onClick={onClick}>
      Add photo
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Add photo' }) as HTMLButtonElement;
  expect(button.disabled).toBe(false);
  await user.click(button);
  expect(onClick).toHaveBeenCalledTimes(1);

  rerender(
    <Button loading onClick={onClick}>
      Add photo
    </Button>,
  );
  const loading = screen.getByRole('button', { name: 'Add photo' }) as HTMLButtonElement;
  expect(loading.disabled).toBe(true);
  await user.click(loading);
  expect(onClick).toHaveBeenCalledTimes(1);
});

test('Metric renders label, formatted value and test id', () => {
  render(<Metric label="RMS error" value="0.154" unit="px" hint="Healthy" testId="metric-rms" />);
  const metric = screen.getByTestId('metric-rms');
  expect(metric.textContent).toContain('RMS error');
  expect(metric.textContent).toContain('0.154');
  expect(metric.textContent).toContain('px');
  expect(metric.textContent).toContain('Healthy');
});
