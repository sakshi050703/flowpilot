import Link from 'next/link';
import { AuthForm } from '../../../components/AuthForm';

export default function LoginPage() {
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Log in</h1>
      <AuthForm mode="login" />
      <p className="text-sm text-slate-600">
        No account yet? <Link className="underline" href="/signup">Create one</Link>.
      </p>
      <p className="text-sm text-slate-600">
        <Link className="underline" href="/forgot-password">Forgot your password?</Link>
      </p>
    </main>
  );
}
