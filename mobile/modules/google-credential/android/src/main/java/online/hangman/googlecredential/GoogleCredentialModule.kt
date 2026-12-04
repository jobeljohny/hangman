package online.hangman.googlecredential

import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * "Sign in with Google" through Android's Credential Manager. Returns a Google ID token that the app
 * exchanges for a Firebase session (GoogleAuthProvider.credential). No Firebase code lives here.
 *
 * Error codes (`error.code` in JS): CANCELED, NO_CREDENTIAL, NO_ACTIVITY, FAILED.
 */
class GoogleCredentialModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("GoogleCredential")

    /**
     * Shows Google's account picker (the explicit-button flow, which also offers adding an account).
     * `serverClientId` is the project's *web* OAuth client id: the ID token's audience, which Firebase verifies.
     */
    AsyncFunction("signInAsync") Coroutine { serverClientId: String ->
      val activity = appContext.currentActivity
        ?: throw CodedException("NO_ACTIVITY", "No foreground activity to show the account picker", null)

      val request = GetCredentialRequest.Builder()
        .addCredentialOption(GetSignInWithGoogleOption.Builder(serverClientId).build())
        .build()

      val result = try {
        CredentialManager.create(activity).getCredential(activity, request)
      } catch (e: GetCredentialCancellationException) {
        throw CodedException("CANCELED", "Sign-in was canceled", e)
      } catch (e: NoCredentialException) {
        throw CodedException("NO_CREDENTIAL", "No Google account available on this device", e)
      } catch (e: GetCredentialException) {
        throw CodedException("FAILED", e.message ?: "Sign-in failed", e)
      }

      val credential = result.credential
      if (credential !is CustomCredential || credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
        throw CodedException("FAILED", "Unexpected credential type: ${credential.type}", null)
      }
      val google = try {
        GoogleIdTokenCredential.createFrom(credential.data)
      } catch (e: GoogleIdTokenParsingException) {
        throw CodedException("FAILED", "Invalid Google ID token", e)
      }

      mapOf(
        "idToken" to google.idToken,
        "email" to google.id,
        "displayName" to google.displayName,
      )
    }

    /** Clears the remembered account selection, so the next sign-in shows the picker again. */
    AsyncFunction("signOutAsync") Coroutine { ->
      val context = appContext.reactContext ?: return@Coroutine
      CredentialManager.create(context).clearCredentialState(ClearCredentialStateRequest())
    }
  }
}
