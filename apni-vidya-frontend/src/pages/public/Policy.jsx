import { AuthShell } from '../auth/AuthShell';
import './Policy.css';

function Privacy() {
  return <>
    <h1>Privacy Policy</h1>
    <p>Apni Vidya helps institutes manage enrollment, run exams and share results. This notice describes how the LMS handles information you or your institute provide.</p>
    <h2>Institute accounts</h2>
    <p>We use your name, phone number, email and institute information to create and manage your account, send account messages and administer subscriptions. We store a password hash for sign-in. Razorpay processes subscription payments and we record transaction references and payment status.</p>
    <h2>Students and families</h2>
    <p>We send the student’s name, mobile number, selected batch and any parent or guardian details you provide to the institute named on the form. Its staff review the request, contact you and, if approved, set up access. We record when you agree to the notice.</p>
    <p>For a student under 18, a parent or legal guardian should complete the form. Contact the institute before submitting if you need help or want to confirm its process for verifying permission.</p>
    <h2>Exams and reports</h2>
    <p>Institutes can add profiles, class memberships, answer sheets, exam responses and marks. Apni Vidya uses these to grade tests and prepare reports. Access depends on your role. Teachers, administrators, students and linked parents may see relevant records. Keep any shared report links private.</p>
    <h2>Service providers and storage</h2>
    <p>Hosting, database and email providers process information to run the service. Technical logs and network identifiers help diagnose problems and limit abuse. This browser stores a session token for sign-in. Selecting Remember me keeps it across browser sessions. Sign out on shared devices.</p>
    <h2>Retention and requests</h2>
    <p>Account and academic records can stay on file after a trial ends. Ask your institute about its record retention period. To request access, correction or deletion, withdraw consent or raise a concern, contact the institute or email support below. Identify your institute and the request. Never send passwords or one-time codes.</p>
    <p>Withdrawing permission may prevent an institute from processing an enrollment or providing account access. Some records may need to be kept for billing or legal obligations.</p>
  </>;
}

function Terms() {
  return <>
    <h1>Terms of Service</h1>
    <p>These terms cover the use of Apni Vidya for enrollment, exams, grading and reporting. Use your own account and provide accurate information. If you act for an institute, you need authority to manage its account.</p>
    <h2>Enrollment and permission</h2>
    <p>The institute decides admission, batches, course fees and schedules. A request does not guarantee a place. A parent or legal guardian should submit for a student under 18. Institutes are responsible for collecting and verifying the permissions needed to use student records.</p>
    <h2>Account and exam rules</h2>
    <p>Protect your sign-in details and report suspected misuse to support. Only access records assigned to you. Follow your institute’s exam rules. Do not share private reports, submit false requests, disrupt tests or upload material you lack permission to use.</p>
    <h2>Trial and billing</h2>
    <p>The institute trial lasts seven days from institute creation. Standard plans start at ₹80 per student per month. Check the amount and student count in Billing before paying. Contact support about renewals, cancellations or payment errors. Course fees charged by your institute are separate.</p>
    <h2>Exam results and support</h2>
    <p>Ask the institute to review grading, scanned answers or account assignments. For platform issues, send the page name and a description of the problem to support. Leave out student records and login codes.</p>
  </>;
}

export function Policy({ terms = false }) {
  return <AuthShell wide>
    <article className="av-policy">
      {terms ? <Terms /> : <Privacy />}
      <h2>Contact Apni Vidya</h2>
      <p>Agartala, Tripura, India · <a href="mailto:apnividya.in@gmail.com">apnividya.in@gmail.com</a></p>
      <p><a href="/">Return to the homepage</a></p>
    </article>
  </AuthShell>;
}
