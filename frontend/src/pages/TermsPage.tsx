import { Link } from 'react-router'
import LegalPage, { Contact } from './LegalPage'

function TermsPage() {
  return (
    <LegalPage title="Terms of Service" other={{ to: '/privacy', label: 'Privacy Policy' }}>
      <div className="legal-summary">
        <p>
          <strong>In short:</strong> Adiuvare is a free student project. Use it fairly, double-check anything it reads
          from an image, and keep your own copy of anything important, because we can't promise it will always be
          available or error-free.
        </p>
      </div>

      <p>
        These terms apply to your use of Adiuvare, a class schedule planner made as a student project by IP Project
        Group 7 ("we", "us"). By using Adiuvare, as a guest or with a Google account, you agree to these terms and to
        our <Link to="/privacy">Privacy Policy</Link>. If you don't agree, please don't use Adiuvare.
      </p>

      <h2>1. What Adiuvare is</h2>
      <p>
        Adiuvare helps you build and view your weekly class schedule. You can add classes yourself, import them from a
        picture of your schedule, keep up to 10 saved schedules when signed in, and add your classes to Google Calendar.
        Adiuvare is free to use.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>
          You can use Adiuvare as a <strong>guest</strong>, whose schedule is tied to the browser they use, or{' '}
          <strong>sign in with Google</strong> so your schedules follow you to any device.
        </li>
        <li>You're responsible for activity on your account and for keeping your Google account secure.</li>
        <li>
          If you sign in with Google after using Adiuvare as a guest, your guest schedule isn't carried over to your
          account and is deleted.
        </li>
      </ul>

      <h2>3. Acceptable use</h2>
      <p>When using Adiuvare, you agree not to:</p>
      <ul>
        <li>use bots, scripts or other automated means to create accounts, sign in, import or store data;</li>
        <li>try to get around Adiuvare's security checks or limits, or access anyone else's account or data;</li>
        <li>overload, disrupt or attack the service or the services it relies on;</li>
        <li>upload content that is illegal, harmful, or that you don't have the right to share;</li>
        <li>use Adiuvare to break any law or anyone else's rights.</li>
      </ul>
      <p>We may limit or remove access for anyone who breaks these rules.</p>

      <h2>4. Your content</h2>
      <p>
        Your schedules, classes and the images you import remain yours. You give us permission to store and process
        them only as needed to run Adiuvare for you, as described in the{' '}
        <Link to="/privacy">Privacy Policy</Link>. You can delete your content at any time.
      </p>

      <h2>5. Importing from images</h2>
      <p>
        Adiuvare reads schedule images automatically, using Google Gemini or a text reader on your device. Automatic
        reading can make mistakes, such as a wrong time, day or course code. Always review the classes it finds before
        adding them and check them against your official schedule. You're responsible for the schedule you rely on.
      </p>

      <h2>6. Google Calendar</h2>
      <p>
        If you use Sync GCal, Adiuvare adds the events you confirm to your Google Calendar. Check them there. Events
        stay in your calendar until you remove them, even if you later delete them in Adiuvare or remove Adiuvare's
        access to your Google account.
      </p>

      <h2>7. Other services</h2>
      <p>
        Adiuvare relies on services run by others, including Google, Cloudflare, Vercel and Neon. Your use of Google
        features is also subject to Google's own terms. We aren't responsible for how these services work or for their
        outages.
      </p>

      <h2>8. No guarantees</h2>
      <p>
        Adiuvare is a student project provided "as is" and "as available". We work to keep it running and your data
        safe, but we can't promise it will always be available, error-free or secure, or that your data will never be
        lost. Keep your own record of anything important, such as your official class schedule. Features may change, and
        the service may be paused or end, for example when the course or project ends.
      </p>

      <h2>9. Limitation of liability</h2>
      <p>
        To the extent the law allows, the Adiuvare team isn't liable for any indirect or consequential loss, or for
        missed classes, wrong schedules, lost data or other problems arising from using or being unable to use Adiuvare.
      </p>

      <h2>10. Ending your use</h2>
      <p>
        You can stop using Adiuvare at any time. To delete your account and its data, <Contact />. You can also remove
        Adiuvare's access to your Google account at{' '}
        <a href="https://myaccount.google.com/permissions" target="_blank" rel="noopener noreferrer">
          myaccount.google.com/permissions
        </a>
        .
      </p>

      <h2>11. Changes to these terms</h2>
      <p>
        We may update these terms. When we do, we'll change the effective date above, and for important changes we'll
        let users know in Adiuvare. Continuing to use Adiuvare after a change means you accept the updated terms.
      </p>

      <h2>12. Contact</h2>
      <p>
        Questions about these terms? Please <Contact />.
      </p>
    </LegalPage>
  )
}

export default TermsPage
