import { makeSecretProviderDefinitionRegistry } from "@scentra/secret-provider-core/shared/definition";
import * as OnePassword from "@scentra/secret-provider-onepassword/shared/definition";

export const builtInSecretProviderDefinitions = makeSecretProviderDefinitionRegistry([
  OnePassword.definition,
]);
