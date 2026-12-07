import { Link } from 'react-router';

export function NotFoundPage() {
  return (
    <div className="narrow">
      <h1>Not found</h1>
      <p>There is nothing here, or it is not yours to see.</p>
      <p>
        <Link to="/">Back to the drops</Link>
      </p>
    </div>
  );
}
