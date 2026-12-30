import React from 'react';
import { useRouter } from 'expo-router';

import { LicensesScreen } from '@/screens';

export default function LicensesRoute(): React.JSX.Element {
  const router = useRouter();

  return <LicensesScreen onBack={() => router.back()} />;
}
