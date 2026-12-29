# App Android do Next Level

O app abre `https://nextleveletec.vercel.app` em tela cheia (Trusted Web Activity).
Mudanças no site chegam ao app sem nova versão na Play Store.

## Gerar uma nova versão

1. Aumente `versionCode` e `versionName` em `app/build.gradle`.
2. Crie `android/keystore.properties` (não vai para o Git):

   ```
   storeFile=/caminho/nextlevel-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```

3. Com o Android SDK 36 e o Gradle 8.14, rode `gradle bundleRelease` nesta pasta.
4. Envie `app/build/outputs/bundle/release/app-release.aab` na Play Console.

## Vínculo com o site

`/.well-known/assetlinks.json` precisa conter o SHA-256 da chave de envio **e** o da chave
de assinatura do Google (Play Console → Integridade do app → Assinatura de apps).
Sem o segundo, o app instalado pela loja mostra a barra de endereço.
