import { useState } from 'react';

import { AuthLayout } from '@/components/auth-layout';
import { FormError } from '@/components/auth/form-parts';
import { Button } from '@/components/button';
import { ThemedText } from '@/components/themed-text';
import { chooseLibraryFile } from './libraryFile';

/** The first screen in file mode: the app has no books until a data file is chosen. */
export function ChooseFile({ onReady }: { onReady: () => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function choose() {
    setBusy(true);
    setError('');
    try {
      if ((await chooseLibraryFile()) !== null) onReady();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The file could not be read.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthLayout headline="Fill your shelves" subtitle="Your books come from one file on this phone. It works without internet.">
      <ThemedText type="heading">Choose your data file</ThemedText>
      <ThemedText themeColor="textSecondary">
        Pick library-data.json from the folder where you saved it. You only do this once.
      </ThemedText>
      <FormError message={error} />
      <Button title="Choose data file" icon="folder-open-outline" loading={busy} onPress={() => void choose()} />
    </AuthLayout>
  );
}
