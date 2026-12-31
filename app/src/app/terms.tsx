import React from 'react';
import { useRouter } from 'expo-router';

import { LegalScreen } from '@/screens';

export default function TermsRoute(): React.JSX.Element {
  const router = useRouter();

  return <LegalScreen document="terms" onBack={() => router.back()} />;
}
