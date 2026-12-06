import Link from 'next/link'
import { Suspense } from 'react'
import { parseStatus, ReviewQueue } from '@/components/review-queue'
import { Skeleton } from '@/components/ui'
import { getActiveBrand } from '@/lib/data'
import { STATUS_LABEL } from '@/lib/types'

async function Inbox({ searchParams }: { searchParams: Promise<{ estado?: string }> }) {
  const [{ estado }, { brand }] = await Promise.all([searchParams, getActiveBrand()])
  const status = parseStatus(estado)
  return (
    <div className="grid lg:h-screen lg:grid-cols-[320px_1fr] xl:grid-cols-[340px_1fr]">
      <ReviewQueue brandId={brand.id} status={status} />
      <section className="grid place-items-center px-6 py-16 text-center">
        <div className="max-w-sm">
          <div className="mx-auto mb-6 aspect-[9/16] w-28 rounded-[22px] border-[6px] border-ink bg-white" />
          <h2 className="font-serif text-[30px] leading-tight">
            {status === 'draft' ? 'Escolhe um conteúdo para rever' : `Escolhe um conteúdo ${STATUS_LABEL[status].toLowerCase()}`}
          </h2>
          <p className="mt-2 text-muted">Vês como fica no Instagram e no Facebook e decides o canal, onde e quando, tudo no mesmo ecrã.</p>
          <Link href="/criar" className="btn-primary mt-6">Criar conteúdo</Link>
        </div>
      </section>
    </div>
  )
}

export default function Page(props: PageProps<'/conteudos'>) {
  return (
    <Suspense
      fallback={
        <div className="grid gap-4 p-5 lg:h-screen lg:grid-cols-[320px_1fr]">
          <Skeleton className="h-full min-h-60" />
          <Skeleton className="h-full min-h-96" />
        </div>
      }
    >
      <Inbox searchParams={props.searchParams as Promise<{ estado?: string }>} />
    </Suspense>
  )
}
