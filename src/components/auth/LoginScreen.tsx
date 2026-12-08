'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { BookMarked, Layers, Search, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth } from '../../context/AuthContext.tsx';
import heroImage from '../../assets/images/devbook_desk_hero_1796742705258.jpg';

export function LoginScreen({
  mode = 'login',
  initialError,
}: {
  mode?: 'login' | 'register';
  initialError?: string;
}) {
  const { user, loading, login, loginWithEmail, signUp, authError, clearError } =
    useAuth();
  const router = useRouter();
  const [signingIn, setSigningIn] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const isRegister = mode === 'register';

  useEffect(() => {
    if (!loading && user) router.replace('/dashboard');
  }, [loading, router, user]);

  const handleLogin = async () => {
    if (signingIn) return;
    setSigningIn(true);
    clearError();
    try {
      await login();
    } catch {
      // Error surfaced via authError in context
    } finally {
      setSigningIn(false);
    }
  };

  const handleEmailSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (signingIn) return;
    setSigningIn(true);
    clearError();
    try {
      if (isRegister) {
        await signUp(email, password, displayName);
      } else {
        await loginWithEmail(email, password);
      }
    } catch {
      // Error is shown through authError.
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EFE8DA] text-[#1F1A17] flex flex-col">
      <header className="px-6 py-5 border-b border-[#E2D9C8] bg-[#FAF6EE]">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-8">
          <span className="font-display text-2xl font-bold tracking-tight text-[#3B2820] whitespace-nowrap shrink-0">
            DevBook
          </span>
          <span className="text-xs sm:text-sm text-[#5E544C] whitespace-nowrap">
            Cahier numérique pour développeurs
          </span>
        </div>
      </header>

      <main className="flex-1 flex items-center py-10 px-4 sm:px-6">
        <div className="max-w-6xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
          <section className="lg:col-span-6 bg-[#FAF6EE] border border-[#E2D9C8] rounded-2xl p-6 sm:p-10 flex flex-col justify-between notebook-shadow">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#996C3E]">
                Papeterie numérique · Édition développeur
              </p>

              <h1 className="mt-3 font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold leading-[1.12] text-[#1F1A17] [text-wrap:balance]">
                Tous tes projets. Tous tes liens. Un seul endroit.
              </h1>

              <p className="mt-4 text-base text-[#5E544C] leading-relaxed max-w-xl">
                Organise tes documentations, dépôts, outils de développement et
                applications dans de véritables cahiers à feuilleter, avec six
                emplacements clairs par feuille.
              </p>

              <div className="mt-8 space-y-4 border-t border-[#E2D9C8] pt-6">
                <div className="flex items-start gap-3">
                  <BookMarked className="w-5 h-5 text-[#996C3E] mt-0.5 shrink-0" />
                  <p className="text-sm text-[#1F1A17]">
                    Cahiers reliés et feuilles numérotées limitées à six
                    ressources pour rester lisible.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Layers className="w-5 h-5 text-[#996C3E] mt-0.5 shrink-0" />
                  <p className="text-sm text-[#1F1A17]">
                    Aperçu automatique des URLs côté serveur avec édition manuelle
                    toujours possible.
                  </p>
                </div>
                <div className="flex items-start gap-3">
                  <Search className="w-5 h-5 text-[#996C3E] mt-0.5 shrink-0" />
                  <p className="text-sm text-[#1F1A17]">
                    Favoris et recherche instantanée par titre, catégorie ou lien.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-8 pt-6 border-t border-[#E2D9C8]">
              {(authError || initialError) && (
                <div
                  role="alert"
                  className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  {authError ?? initialError}
                </div>
              )}

              <button
                type="button"
                onClick={handleLogin}
                disabled={signingIn}
                className="w-full sm:w-auto min-h-[48px] px-6 py-3 rounded-xl bg-white border border-[#D4C7B2] hover:bg-[#FDFBF7] hover:border-[#B48454] text-[#1F1A17] text-sm font-semibold inline-flex items-center justify-center gap-3 shadow-sm transition-all cursor-pointer disabled:opacity-60"
              >
                <svg
                  className="w-5 h-5 shrink-0"
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <path
                    fill="#EA4335"
                    d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                  />
                  <path
                    fill="#34A853"
                    d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                  />
                </svg>
                <span>
                  {signingIn ? 'Redirection…' : 'Continuer avec Google'}
                </span>
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-[#8B7F72]">
                <span className="h-px flex-1 bg-[#E2D9C8]" />
                <span>OU</span>
                <span className="h-px flex-1 bg-[#E2D9C8]" />
              </div>

              <form onSubmit={handleEmailSubmit} className="space-y-3">
                {isRegister && (
                  <label className="block text-sm font-medium text-[#3B2820]">
                    Nom
                    <input
                      autoComplete="name"
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-[#D4C7B2] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#996C3E] focus:ring-2 focus:ring-[#996C3E]/15"
                    />
                  </label>
                )}
                <label className="block text-sm font-medium text-[#3B2820]">
                  Adresse e-mail
                  <input
                    autoComplete="email"
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#D4C7B2] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#996C3E] focus:ring-2 focus:ring-[#996C3E]/15"
                  />
                </label>
                <label className="block text-sm font-medium text-[#3B2820]">
                  Mot de passe
                  <input
                    autoComplete={isRegister ? 'new-password' : 'current-password'}
                    type="password"
                    required
                    minLength={isRegister ? 12 : 1}
                    maxLength={128}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-[#D4C7B2] bg-white px-3 py-2.5 text-sm outline-none focus:border-[#996C3E] focus:ring-2 focus:ring-[#996C3E]/15"
                  />
                  {isRegister && (
                    <span className="mt-1 block text-xs font-normal text-[#5E544C]">
                      12 caractères minimum.
                    </span>
                  )}
                </label>
                <button
                  type="submit"
                  disabled={signingIn}
                  className="w-full min-h-[46px] rounded-xl bg-[#3B2820] px-5 py-3 text-sm font-semibold text-[#FAF6EE] transition-colors hover:bg-[#52382D] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {signingIn
                    ? 'Connexion en cours…'
                    : isRegister
                      ? 'Créer mon compte'
                      : 'Se connecter par e-mail'}
                </button>
              </form>

              <p className="mt-4 text-center text-sm text-[#5E544C]">
                {isRegister ? 'Déjà un compte ?' : 'Pas encore de compte ?'}{' '}
                <Link
                  href={isRegister ? '/login' : '/register'}
                  className="font-semibold text-[#6D28D9] hover:text-[#5B21B6]"
                >
                  {isRegister ? 'Se connecter' : 'Créer un compte'}
                </Link>
              </p>

              <p className="mt-3 flex items-center gap-2 text-xs text-[#5E544C]">
                <ShieldCheck className="w-4 h-4 text-[#996C3E] shrink-0" />
                <span>
                  Chaque espace est strictement privé et isolé par utilisateur.
                </span>
              </p>
            </div>
          </section>

          <div className="lg:col-span-6 relative rounded-2xl overflow-hidden border border-[#E2D9C8] bg-[#3B2820] min-h-[260px] lg:min-h-[480px] notebook-shadow">
            <img
              src={heroImage.src}
              alt="Cahier ouvert en cuir brun foncé aux pages ivoire sur un bureau en lin beige"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#2B1C16]/85 via-[#2B1C16]/25 to-transparent flex items-end p-6 sm:p-8">
              <div className="text-[#FAF6EE]">
                <p className="text-xs text-[#E2D9C8]/90">
                  Inspiration papeterie · Format 6 emplacements
                </p>
                <p className="mt-1 font-display text-xl sm:text-2xl font-medium">
                  Feuillette tes ressources comme un carnet d’atelier.
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
