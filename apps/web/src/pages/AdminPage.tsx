import { useAuth } from '../auth-context.ts';
import { AdminOrders } from '../components/AdminOrders.tsx';
import { NewDropForm } from '../components/NewDropForm.tsx';

/** The API refuses non-admins; this only keeps the page from looking broken. */
export function AdminPage() {
  const { player } = useAuth();
  if (!player?.isAdmin) {
    return (
      <div className="narrow">
        <h1>Admins only</h1>
        <p>This account cannot manage drops.</p>
      </div>
    );
  }

  return (
    <>
      <h1>Admin</h1>
      <div className="admin">
        <NewDropForm />
        <AdminOrders />
      </div>
    </>
  );
}
