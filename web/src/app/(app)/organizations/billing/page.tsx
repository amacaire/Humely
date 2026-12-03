import { redirect } from 'next/navigation';

/** The wholesale billing is a view of « Offre et facturation » now: the old address (bookmarks, e-mails, search) leads there. */
export default function Page() {
  redirect('/organizations/offer?vue=facturation');
}
