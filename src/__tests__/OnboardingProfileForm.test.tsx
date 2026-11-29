import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { OnboardingProfileForm } from '../components/forms/OnboardingProfileForm';
import type { SelectedLocation } from '../types/breathewise';

const DELHI: SelectedLocation = {
  name: 'New Delhi',
  admin1: 'Delhi',
  country: 'India',
  countryCode: 'IN',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: 'Asia/Kolkata',
};

describe('9. Frontend Form Validation Tests: OnboardingProfileForm', () => {
  it('rejects empty/invalid household size and 0 km non-remote commute distance', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <OnboardingProfileForm
        initialProfile={null}
        currentLocation={DELHI}
        onSave={onSave}
      />
    );

    const sizeInput = screen.getByLabelText(/Household Size/i);
    await user.clear(sizeInput);
    const distInput = screen.getByLabelText(/One-Way Distance/i);
    await user.clear(distInput);
    await user.type(distInput, '0');

    await user.click(screen.getByRole('button', { name: /Save Profile & Personalize/i }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent(/Household size must be a whole number between 1 and 20/i);
    expect(alert).toHaveTextContent(/greater than 0 km/i);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('rejects unconfirmed city search text until user selects from dropdown or clears it', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <OnboardingProfileForm
        initialProfile={null}
        currentLocation={DELHI}
        onSave={onSave}
      />
    );

    const cityInput = screen.getByLabelText(/Primary City/i);
    fireEvent.change(cityInput, { target: { value: 'Pune' } });

    await user.click(screen.getByRole('button', { name: /Save Profile & Personalize/i }));

    expect(screen.getByRole('alert')).toHaveTextContent(
      /Please select a matching city from the dropdown for "Pune"/i
    );
    expect(onSave).not.toHaveBeenCalled();
  });

  it('allows 0 km commute when Remote is chosen, tracks aria-pressed toggles, and saves sanitized profile', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();

    render(
      <OnboardingProfileForm
        initialProfile={null}
        currentLocation={DELHI}
        onSave={onSave}
      />
    );

    const commuteSelect = screen.getByLabelText(/Primary Commute Method/i);
    await user.selectOptions(commuteSelect, 'remote');

    const distInput = screen.getByLabelText(/One-Way Distance/i);
    expect(distInput).toBeDisabled();
    expect(distInput).toHaveValue(0);

    const childrenBtn = screen.getByRole('button', { name: /Children in Household/i });
    expect(childrenBtn).toHaveAttribute('aria-pressed', 'false');
    await user.click(childrenBtn);
    expect(childrenBtn).toHaveAttribute('aria-pressed', 'true');

    const hepaBtn = screen.getByRole('button', { name: /HEPA Air Purifier/i });
    await user.click(hepaBtn);
    expect(hepaBtn).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('button', { name: /Save Profile & Personalize/i }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({
        location: DELHI,
        commuteMethod: 'remote',
        commuteDistanceKm: 0,
        hasChildren: true,
        indoorFacilities: expect.arrayContaining(['hepa_purifier']),
      })
    );
  });
});
