"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Suspense, useState } from "react";

const loginSchema = z.object({
  identifier: z.string().min(3, "Enter email or mobile number"),
  password: z.string().min(6, "Password is required"),
});

type LoginFormValues = z.infer<typeof loginSchema>;

function LoginContent() {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = searchParams.get("callbackUrl") ?? "/";

  const onSubmit = async (values: LoginFormValues) => {
    setLoading(true);
    setError(null);
    const response = await signIn("credentials", {
      redirect: false,
      identifier: values.identifier,
      password: values.password,
      callbackUrl,
    });
    setLoading(false);

    if (!response || response.error) {
      setError("Invalid credentials. Please try again.");
      return;
    }

    if (response.url) {
      router.replace(response.url);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl border border-slate-800 bg-slate-900/70 p-8 shadow-2xl backdrop-blur">
        <div className="mb-8 text-center">
          <h1 className="text-3xl font-semibold text-white">FireGuard QR</h1>
          <p className="mt-2 text-sm text-slate-300">
            Login to manage and inspect fire extinguishers on the go.
          </p>
        </div>
        <form className="space-y-6" onSubmit={handleSubmit(onSubmit)}>
          <div>
            <label className="text-sm font-medium text-slate-200">Email or Mobile</label>
            <input
              {...register("identifier")}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-slate-100 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/40"
              placeholder="john@company.com or 9876543210"
              autoComplete="username"
            />
            {errors.identifier && (
              <p className="mt-1 text-sm text-rose-400">{errors.identifier.message}</p>
            )}
          </div>
          <div>
            <label className="text-sm font-medium text-slate-200">Password</label>
            <input
              type="password"
              {...register("password")}
              className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950/80 px-4 py-3 text-slate-100 outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/40"
              placeholder="********"
              autoComplete="current-password"
            />
            {errors.password && (
              <p className="mt-1 text-sm text-rose-400">{errors.password.message}</p>
            )}
          </div>
          {error && <p className="text-sm text-rose-400">{error}</p>}
          <button
            type="submit"
            className="flex w-full items-center justify-center rounded-xl bg-emerald-500 px-4 py-3 text-base font-semibold text-white transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-emerald-800"
            disabled={loading}
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>
      </div>
      <p className="mt-6 text-xs text-slate-400">
        Mobile-first QR scanning app for fire extinguisher management.
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-slate-300">Loading...</div>}>
      <LoginContent />
    </Suspense>
  );
}
