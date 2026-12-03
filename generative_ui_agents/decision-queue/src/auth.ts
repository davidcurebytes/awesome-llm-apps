import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

/**
 * User accounts via Google (Auth.js).
 * Inbox/Calendar/send scopes are granted separately via /api/auth/google
 * so demo visitors can browse fixtures without a Gmail consent screen.
 */
export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Google({
      clientId:
        process.env.AUTH_GOOGLE_ID ||
        process.env.DECISION_QUEUE_GOOGLE_CLIENT_ID,
      clientSecret:
        process.env.AUTH_GOOGLE_SECRET ||
        process.env.DECISION_QUEUE_GOOGLE_CLIENT_SECRET,
    }),
  ],
  session: { strategy: "jwt" },
  trustHost: true,
  callbacks: {
    jwt({ token, profile }) {
      if (profile && "sub" in profile && profile.sub) {
        token.sub = profile.sub;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user && token.sub) {
        session.user.id = token.sub;
      }
      return session;
    },
  },
});
