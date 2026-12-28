import { moduleByKey } from '@admin/modules';
import { ModuleScreen } from '@admin/components/module-screen';

export default function AdminStudentsTab() {
  const module = moduleByKey('students');
  if (!module) return null;
  return <ModuleScreen module={module} />;
}
