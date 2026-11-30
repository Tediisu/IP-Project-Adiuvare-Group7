import { Link } from 'react-router'
import LegalPage, { Contact } from './LegalPage'

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" other={{ to: '/terms', label: 'Terms of Service' }}>
      <div className="legal-summary">
        <p>
          <strong>In short:</strong>
        </p>
        <ul>
          <li>We keep only what Adiuvare needs to work: your schedules, your settings, and, if you sign in, your Google name and email.</li>
          <li>We never sell your data, show ads, or use tracking or analytics tools.</li>
          <li>We only add events to your Google Calendar when you ask us to, and we never read your existing events.</li>
          <li>Schedule images you import are read and then discarded, never stored.</li>
        </ul>
      </div>

      <p>
        Adiuvare is a class schedule planner made as a student project by IP Project Group 7. This policy explains what
        information Adiuvare handles, why, who else is involved, and the choices you have. "We" and "us" mean the
        Adiuvare team.
      </p>

      <h2>1. Information we collect</h2>

      <h3>If you sign in with Google</h3>
      <ul>
        <li>
          <strong>Your Google account ID, name and email address</strong>, so your schedules belong to you and follow
          you to any device.
        </li>
        <li>
          <strong>Google access and refresh tokens</strong>, which let Adiuvare add events to your Google Calendar when
          you use Sync GCal. We store them only for that purpose.
        </li>
      </ul>

      <h3>Everyone, signed in or guest</h3>
      <ul>
        <li>
          <strong>Your schedules</strong>: up to 10 saved schedules for signed-in users (one for guests), and each
          class's title, days, times, type, color, room and instructor.
        </li>
        <li>
          <strong>Your settings</strong>: schedule names, grid hours, week start, weekend display and light or dark
          theme.
        </li>
        <li>
          <strong>Session identifiers</strong>, which keep you signed in or tie a guest's schedule to their browser. We
          store only a scrambled (hashed) form of these, so a copy of our database can't be used to sign in as you.
        </li>
      </ul>

      <h3>When you import a schedule image</h3>
      <ul>
        <li>
          <strong>Signed in:</strong> the image is sent to Google's Gemini service to read the classes in it, and then
          discarded. We don't store it. We keep a note of when you imported (not the image) for up to an hour, to
          enforce the import limit.
        </li>
        <li>
          <strong>Guests</strong>, or when Gemini is unavailable: the image is read on your own device and never
          leaves it. Your browser downloads the text-reading engine from a public content network the first time.
        </li>
      </ul>
      <p>
        Before uploading, Adiuvare shrinks and re-saves the image on your device, which removes hidden details such as a
        phone photo's location.
      </p>

      <h3>What we don't collect</h3>
      <p>
        We don't use advertising, analytics or tracking tools. We don't read your Google Calendar, your Gmail, your
        contacts or anything else in your Google account beyond what's listed above.
      </p>

      <h2>2. How we use it</h2>
      <ul>
        <li>To show, save and sync your schedules across your devices.</li>
        <li>To add events to your Google Calendar, only when you choose Sync GCal and confirm.</li>
        <li>To read class schedules from images you import.</li>
        <li>To keep Adiuvare secure, for example by blocking automated sign-ups and abuse.</li>
      </ul>
      <p>We don't use your information for anything else, and we never sell it.</p>

      <h2>3. Google user data</h2>
      <p>
        Adiuvare's use and transfer of information received from Google APIs adheres to the{' '}
        <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener noreferrer">
          Google API Services User Data Policy
        </a>
        , including the Limited Use requirements. Specifically:
      </p>
      <ul>
        <li>We use your Google profile (ID, name, email) only to create and identify your Adiuvare account.</li>
        <li>
          We use Google Calendar access only to create the class events you choose to sync. We don't read, change or
          delete your other events.
        </li>
        <li>
          We don't transfer Google user data to others, except as needed to run Adiuvare (see section 4), to comply with
          the law, or for security.
        </li>
        <li>We don't use Google user data for advertising, and no person at Adiuvare reads it except to fix a problem you report or as required by law.</li>
      </ul>
      <p>
        You can remove Adiuvare's access to your Google account at any time at{' '}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
          myaccount.google.com/permissions
        </a>
        .
      </p>

      <h2>4. Services that help run Adiuvare</h2>
      <div className="legal-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Service</th>
              <th>What it does</th>
              <th>What it receives</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Google Sign-In and Google Calendar</td>
              <td>Signing in; adding events you sync</td>
              <td>Your sign-in, and the class events you choose to sync</td>
            </tr>
            <tr>
              <td>Google Gemini API</td>
              <td>Reading schedule images for signed-in users</td>
              <td>
                The image you import. Gemini runs on Google's free tier, under which Google may use what it receives to
                improve its products. Guests' images are never sent.
              </td>
            </tr>
            <tr>
              <td>Cloudflare Turnstile</td>
              <td>Checking that sign-ins come from people, not bots</td>
              <td>Technical details from your browser and connection, such as your IP address</td>
            </tr>
            <tr>
              <td>Vercel</td>
              <td>Hosting the website and server</td>
              <td>Your requests to Adiuvare, as with any website host</td>
            </tr>
            <tr>
              <td>Neon</td>
              <td>The database that stores accounts and schedules</td>
              <td>The information described in section 1</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>Each of these services handles data under its own privacy policy.</p>

      <h2>5. Cookies and browser storage</h2>
      <div className="legal-table-wrap">
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Purpose</th>
              <th>Lasts</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                <code>adiuvare_session</code>
              </td>
              <td>Keeps you signed in</td>
              <td>30 days, or until you log out</td>
            </tr>
            <tr>
              <td>
                <code>adiuvare_guest</code>
              </td>
              <td>Connects a guest to their schedule in this browser</td>
              <td>1 year, or until you sign in or log out</td>
            </tr>
            <tr>
              <td>
                <code>adiuvare_oauth_state</code>
              </td>
              <td>Protects Google sign-in from forgery</td>
              <td>10 minutes</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p>
        These cookies are necessary for Adiuvare to work and can't be read by scripts on the page. Adiuvare also keeps
        your name, email, theme, schedule title and grid settings in your browser's local storage so the dashboard loads
        quickly. Logging out clears them. We don't use advertising or tracking cookies.
      </p>

      <h2>6. How long we keep it</h2>
      <ul>
        <li>Your account and schedules stay until you delete them or ask us to delete your account.</li>
        <li>Deleted classes and schedules are removed from our database straight away.</li>
        <li>
          A guest's schedule stays while their browser keeps the guest cookie. If a guest signs in with Google, their
          guest schedule is deleted rather than copied into the account.
        </li>
        <li>Sign-in sessions end after 30 days or when you log out.</li>
        <li>Import timestamps are cleared within about an hour. Images are never kept.</li>
      </ul>

      <h2>7. Your choices</h2>
      <ul>
        <li>
          <strong>See and change your data</strong> at any time in Adiuvare.
        </li>
        <li>
          <strong>Delete</strong> classes with Delete, and whole schedules in Schedules → Edit.
        </li>
        <li>
          <strong>Remove Google access</strong> at{' '}
          <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
            myaccount.google.com/permissions
          </a>
          . Events already added to your calendar stay there until you delete them.
        </li>
        <li>
          <strong>Delete your whole account</strong>: <Contact /> and we'll remove your account, schedules and stored
          Google tokens.
        </li>
        <li>
          <strong>Use Adiuvare without an account</strong> as a guest.
        </li>
      </ul>

      <h2>8. Security</h2>
      <p>
        We use HTTPS, store only scrambled session identifiers, keep keys and passwords out of our code, block requests
        from other websites, check sign-ups for bots, and limit how much any one person can store or import. No system
        is perfectly secure, but we work to protect your information and fix problems quickly.
      </p>

      <h2>9. Students and children</h2>
      <p>
        Adiuvare is meant for university students. It isn't directed at children under 13, and we don't knowingly
        collect their information. If you believe a child has used Adiuvare, <Contact /> and we'll delete their data.
      </p>

      <h2>10. Changes to this policy</h2>
      <p>
        If we change this policy, we'll update it on this page and change the effective date above. For important
        changes, we'll let users know in Adiuvare.
      </p>

      <h2>11. Contact</h2>
      <p>
        For questions about your privacy or this policy, <Contact />. See also our <Link to="/terms">Terms of Service</Link>.
      </p>
    </LegalPage>
  )
}

export default PrivacyPage
