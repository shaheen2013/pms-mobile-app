import { useState } from 'react';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function HomeScreen() {
  const [pressCount, setPressCount] = useState(0);

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-background px-6">
      <Button className="min-h-11" onPress={() => setPressCount((count) => count + 1)}>
        <Text>{pressCount === 0 ? 'Test Button' : `Button pressed: ${pressCount}`}</Text>
      </Button>
    </SafeAreaView>
  );
}
