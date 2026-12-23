import Link from 'next/link';
import { AuthForm } from '../../../components/AuthForm';

export default function SignupPage() {
  return (
    <main className="space-y-4">
      <h1 className="text-2xl font-semibold">Create account</h1>
      <p className="text-sm text-slate-600">Passwords need eight characters, a letter and a number.</p>
      <AuthForm mode="signup" />
      <p className="text-sm text-slate-600">
        Already have an account? <Link className="underline" href="/login">Log in</Link>.
      </p>
    </main>
  );
}
