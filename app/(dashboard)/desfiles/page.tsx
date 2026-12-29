import { PageHeader } from '@/components/page-header'
import { DesfilesClient } from '@/components/desfiles/desfiles-client'
import { getDesfilesConTotales } from '@/lib/actions'

export const dynamic = 'force-dynamic'

export default async function DesfilesPage() {
  const desfiles = await getDesfilesConTotales()

  return (
    <div>
      <PageHeader
        title="Desfiles"
        description="Ingresos, egresos y resultado de cada desfile"
        color="#B09EC9"
      />
      <DesfilesClient desfiles={desfiles} />
    </div>
  )
}
