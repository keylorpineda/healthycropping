import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';

import i18n from '@/i18n';
import { CROP_EXAMPLE_PHOTOS, PhotoRejectedScreen } from '@/screens';
import { ThemeProvider } from '@/theme';
import { type SupportedCrop } from '@/version';

function renderWithTheme(ui: React.ReactElement) {
  return render(<ThemeProvider>{ui}</ThemeProvider>);
}

describe('PhotoRejectedScreen (#230)', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('es');
  });

  const esCases: Array<{
    crop: SupportedCrop;
    title: string;
    guidance: string;
    cropName: string;
  }> = [
    {
      crop: 'coffee',
      title: 'No distinguimos una hoja de café',
      guidance: 'Acérquese a una sola hoja, con buena luz, y tome otra foto.',
      cropName: 'Café',
    },
    {
      crop: 'cacao',
      title: 'No distinguimos una mazorca de cacao',
      guidance: 'Acérquese a la mazorca, con buena luz, y tome otra foto.',
      cropName: 'Cacao',
    },
    {
      crop: 'banana',
      title: 'No distinguimos una hoja de banano',
      guidance: 'Acérquese a la hoja, con buena luz, y tome otra foto.',
      cropName: 'Banano',
    },
  ];

  it.each(esCases)(
    'shows Spanish copy, bundled example image, crop check hint, and no disease/percentage for $crop',
    ({ crop, title, guidance, cropName }) => {
      const userUri = `file:///mock/cache/${crop}_rejected.jpg`;
      renderWithTheme(
        <PhotoRejectedScreen
          crop={crop}
          imageUri={userUri}
          onRetake={jest.fn()}
          onBack={jest.fn()}
        />,
      );

      expect(screen.getByTestId('photo-rejected-title')).toHaveTextContent(title);
      expect(screen.getByTestId('photo-rejected-subtitle')).toHaveTextContent(guidance);
      expect(screen.getByTestId('photo-rejected-crop-hint')).toHaveTextContent(
        new RegExp(cropName),
      );
      const userImage = screen.getByTestId('photo-rejected-user-image');
      expect(userImage.props.source).toEqual([{ uri: userUri }]);
      expect(userImage.props.cachePolicy).toBe('none');
      expect(screen.getByTestId('photo-rejected-example-image').props.source).toEqual([
        CROP_EXAMPLE_PHOTOS[crop],
      ]);

      // Must never show a disease name or percentage.
      expect(screen.queryByText(/%/)).toBeNull();
      expect(
        screen.queryByText(/Roya|Moniliasis|Sigatoka|Fusarium|Minador|Cercospora/i),
      ).toBeNull();
    },
  );

  it('shows equivalent English copy when language is switched to en', async () => {
    await i18n.changeLanguage('en');

    renderWithTheme(
      <PhotoRejectedScreen
        crop="cacao"
        imageUri="file:///mock/cache/not_cacao.jpg"
        onRetake={jest.fn()}
        onBack={jest.fn()}
      />,
    );

    expect(screen.getByTestId('photo-rejected-title')).toHaveTextContent(
      "We couldn't make out a cacao pod",
    );
    expect(screen.getByTestId('photo-rejected-subtitle')).toHaveTextContent(
      'Move closer to the pod, in good light, and take another photo.',
    );
    expect(screen.getByTestId('photo-rejected-crop-hint')).toHaveTextContent(/Cacao/i);
    expect(screen.getByTestId('photo-rejected-retake-btn')).toHaveTextContent('Retake photo');
    expect(screen.getByTestId('photo-rejected-tips-btn')).toHaveTextContent('View photo tips');
  });

  it('triggers retake, opens PhotoTipsSheet for the selected crop, and navigates back', () => {
    const onRetake = jest.fn();
    const onBack = jest.fn();

    renderWithTheme(
      <PhotoRejectedScreen
        crop="banana"
        imageUri="file:///mock/cache/not_banana.jpg"
        onRetake={onRetake}
        onBack={onBack}
      />,
    );

    fireEvent.press(screen.getByTestId('photo-rejected-retake-btn'));
    expect(onRetake).toHaveBeenCalledTimes(1);

    fireEvent.press(screen.getByTestId('photo-rejected-tips-btn'));
    expect(screen.getByTestId('photo-rejected-tips-sheet-title')).toHaveTextContent(
      'Consejos para Banano',
    );
    fireEvent.press(screen.getByTestId('photo-rejected-tips-sheet-confirm-btn'));

    fireEvent.press(screen.getByTestId('photo-rejected-back-btn'));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
