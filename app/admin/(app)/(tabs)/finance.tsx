import type { Href } from 'expo-router';

import { ModuleHub } from '@admin/components/module-hub';
import { ADMIN_PATHS } from '@admin/navigation';

export default function AdminFinanceTab() {
  return (
    <ModuleHub
      title="Finance"
      subtitle="Collect, dues and receipts — one balance everywhere."
      groups={['Finance']}
      links={[
        {
          label: 'Collect fees',
          subtitle: 'Take a payment and give a receipt',
          icon: 'cash-outline',
          href: ADMIN_PATHS.collect as Href,
          permissions: ['finance.collect', 'finance.manage', 'finance.edit'],
        },
      ]}
    />
  );
}
