import { Link } from 'react-router-dom';
import { Logo } from '../ui/components';

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <div className="mb-4 flex justify-center">
          <Logo size={44} />
        </div>
        <p className="font-display text-5xl font-semibold" style={{ color: 'var(--accent)' }}>
          404
        </p>
        <h1 className="mt-2 font-display text-xl font-semibold">This square is empty</h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--textDim)' }}>
          The page you asked for is not on the board.
        </p>
        <Link to="/home" className="tta-btn tta-btn-primary mt-5">
          Back to the arena
        </Link>
      </div>
    </div>
  );
}
