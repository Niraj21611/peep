import { requireUser } from "@/lib/auth/session";
import {
  getCredentialVaultByUserId,
  getEncryptedCredentialsByUserId,
} from "@/lib/db/credentials";
import { CredentialsVaultClient } from "./components/CredentialsVaultClient";

export default async function CredentialsPage() {
  const user = await requireUser();

  const [vault, records] = await Promise.all([
    getCredentialVaultByUserId(user.id),
    getEncryptedCredentialsByUserId(user.id),
  ]);

  return (
    <CredentialsVaultClient
      initialVault={vault}
      initialRecords={records}
    />
  );
}

