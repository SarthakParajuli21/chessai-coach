import { ButtonLink } from '@/ui/Button'
import { Page } from '@/ui/Page'

export function NotFoundPage() {
  return (
    <Page title="Page not found" intro="That address doesn’t match any page in the app.">
      <ButtonLink to="/">Go to dashboard</ButtonLink>
    </Page>
  )
}

export function ErrorPage() {
  return (
    <main className="mx-auto max-w-xl px-5 py-20">
      <Page
        title="This page stopped working"
        intro="Something went wrong while showing this page. Your saved data hasn’t been changed."
      >
        <a className="font-semibold text-accent underline underline-offset-4" href="./">
          Reload the app
        </a>
      </Page>
    </main>
  )
}
