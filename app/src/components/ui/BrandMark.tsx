import React from 'react';
import { type StyleProp, type ImageStyle } from 'react-native';
import { Image } from 'expo-image';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- static asset for Metro
const MARK = require('../../../assets/brand/brand-mark.png') as number;

export interface BrandMarkProps {
  /** Edge length in dp (the mark is square with rounded corners). */
  size?: number | undefined;
  testID?: string | undefined;
  style?: StyleProp<ImageStyle> | undefined;
}

/** The HealthyCropping app mark: a leaf inside camera viewfinder corners. */
export function BrandMark({ size = 40, testID, style }: BrandMarkProps): React.JSX.Element {
  return (
    <Image
      source={MARK}
      style={[{ width: size, height: size }, style]}
      contentFit="contain"
      accessible={false}
      testID={testID}
    />
  );
}
