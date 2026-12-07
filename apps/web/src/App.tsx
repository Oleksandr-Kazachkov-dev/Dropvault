import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from './auth-context.ts';

export function App() {
  const { player, isLoading, logout } = useAuth();

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          DropVault
        </Link>
        <nav aria-label="Main">
          <NavLink to="/" end>
            Drops
          </NavLink>
          {player && <NavLink to="/purchases">My purchases</NavLink>}
          {player?.isAdmin && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="session">
          {!isLoading &&
            (player ? (
              <>
                <span>{player.displayName}</span>
                <button type="button" onClick={() => void logout()}>
                  Log out
                </button>
              </>
            ) : (
              <Link to="/login">Log in</Link>
            ))}
        </div>
      </header>
      <main id="main">
        <Outlet />
      </main>
    </>
  );
}
