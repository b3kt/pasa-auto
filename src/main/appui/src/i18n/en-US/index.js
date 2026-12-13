// English (default) message catalog for the customer portal.
// Keys are namespaced by area: `common`/`nav`/`language` for shared UI, `pages.<page>` for screens.
export default {
  app: {
    name: 'Pasa Auto | Customer'
  },

  common: {
    menu: 'Menu',
    themeToLight: 'Switch to light mode',
    themeToDark: 'Switch to dark mode',
    linkNow: 'Link now',
    cancel: 'Cancel',
    close: 'Close',
    save: 'Save',
    logout: 'Logout',
    loggedOut: 'Logged out successfully',
    required: 'Required',
    backToDashboard: 'Back to dashboard',
    offline: "You're offline. Showing data saved from your last visit; changes need a connection."
  },

  language: {
    label: 'Language',
    id: 'Bahasa Indonesia',
    en: 'English'
  },

  emailVerification: {
    banner: 'Please verify your email {email}. Open the link we sent you.',
    resend: 'Resend link',
    sent: 'Verification link sent to {email}',
    alreadyVerified: 'Your email is already verified',
    tooSoon: 'A link was sent recently. Please wait a moment before asking again.',
    failed: 'Could not send the verification link'
  },

  nav: {
    dashboard: 'Dashboard',
    profile: 'Profile',
    vehicles: 'Vehicles',
    bookings: 'Bookings',
    serviceStatus: 'Service Status'
  },

  pages: {
    login: {
      title: 'Sign in',
      identifier: 'Email or phone number',
      password: 'Password',
      submit: 'Sign in',
      identifierRequired: 'Email or phone number is required',
      passwordRequired: 'Password is required',
      sessionExpired: 'Your session has expired. Please sign in again.',
      noAccount: "Don't have an account? Register",
      forgotPassword: 'Forgot password?',
      success: 'Signed in successfully',
      failed: 'Login failed'
    },

    register: {
      title: 'Create your account',
      fullName: 'Full name',
      fullNameRequired: 'Full name is required',
      email: 'Email',
      phone: 'Mobile number',
      contactHint: 'Enter an email, a mobile number, or both - you can sign in with either',
      contactRequired: 'Enter an email or a mobile number',
      password: 'Password',
      passwordRule: 'At least 8 characters',
      submit: 'Register',
      hasAccount: 'Already have an account? Sign in',
      success: 'Account created',
      successVerify: 'Account created. We sent a verification link to {email}.',
      failed: 'Registration failed'
    },

    forgotPassword: {
      title: 'Forgot password',
      intro: "Enter the email you registered with and we'll send you a link to choose a new password.",
      email: 'Email',
      emailRequired: 'Email is required',
      emailInvalid: 'Enter a valid email address',
      submit: 'Send reset link',
      sentTitle: 'Check your email',
      sent: "If {email} is registered, a reset link is on its way. It's valid for a limited time - check your spam folder if you don't see it.",
      phoneOnly: 'Registered with a mobile number only? Contact the workshop to reset your password.',
      backToLogin: 'Back to sign in',
      failed: 'Could not send the reset link. Please try again.'
    },

    resetPassword: {
      title: 'Choose a new password',
      password: 'New password',
      confirmPassword: 'Confirm new password',
      passwordRule: 'At least 8 characters',
      mismatch: "Passwords don't match",
      submit: 'Reset password',
      success: 'Password changed. Sign in with your new password.',
      invalidLink: 'This reset link is invalid or has expired. Request a new one.',
      requestNew: 'Request a new link',
      failed: 'Could not reset the password'
    },

    verifyEmail: {
      title: 'Email verification',
      verifying: 'Verifying your email...',
      success: 'Your email has been verified. Thank you!',
      invalidLink: 'This verification link is invalid or has expired. Sign in and request a new one.',
      continue: 'Continue',
      failed: 'Could not verify your email. Please try again.'
    },

    dashboard: {
      welcome: 'Welcome, {name}',
      notLinked: "Your account isn't linked to your service history yet.",
      customerRecord: 'Customer record',
      editProfile: 'Edit profile',
      myVehicles: 'My vehicles',
      viewVehicles: 'View your registered vehicles',
      bookService: 'Book a service',
      requestAppointment: 'Request an appointment',
      noVehicles: 'No vehicles registered',
      noUpcomingBookings: 'No upcoming bookings',
      serviceHistory: 'Service history',
      viewAll: 'View all',
      noServiceHistory: 'No service records yet'
    },

    profile: {
      title: 'My profile',
      linkFirst: 'Link your account first to manage your customer profile.',
      fullName: 'Full name',
      nameRequired: 'Name is required',
      address: 'Address',
      city: 'City',
      postalCode: 'Postal code',
      mobile: 'Mobile',
      mobileHint: 'Also lets you sign in with this number',
      email: 'Email',
      emailHint: 'Your sign-in email; it cannot be changed here',
      emailVerified: 'Verified',
      emailNotVerified: 'Not verified',
      contactPerson: 'Contact person',
      updated: 'Profile updated',
      updateFailed: 'Could not update profile'
    },

    vehicles: {
      title: 'My vehicles',
      linkFirst: 'Link your account first to see your vehicles.',
      none: 'No vehicles found on your record.',
      addVehicle: 'Add new vehicle',
      editVehicle: 'Edit vehicle',
      plateNumber: 'Plate number',
      brand: 'Brand',
      type: 'Type',
      register: 'Register vehicle',
      registered: 'Vehicle registered successfully',
      registerFailed: 'Failed to register vehicle',
      updated: 'Vehicle updated successfully',
      saveFailed: 'Failed to save vehicle',
      ownedByOther: 'This plate was already registered before — link it to my profile now?',
      ownedBySelf: 'This plate number is already registered to your account.',
      onRecordQuestion: 'This plate is already in our records: {vehicle}, registered to {owner}. Is this your car?',
      onRecordYes: 'Yes, mine',
      onRecordNo: 'No',
      onRecordLinkNote: 'Your account will be linked to this existing customer record and its service history.',
      onRecordTransferNote: 'Only the vehicle will be moved to your account; the existing record stays as it is.',
      useRecordedData: 'Use the recorded brand and type',
      tooManyChecks: 'Too many plate numbers checked. Try again in {minutes} minute(s).',
      linkPendingApproval: 'The contact details on record differ from yours, so our staff will confirm the link first.',
      claimNow: 'Link now',
      claimConfirmTitle: 'Link vehicle',
      claimConfirmMessage: 'Link plate {nopol} to your profile now? Ownership will be transferred from the current owner.',
      claimLinked: 'Vehicle linked to your profile',
      claimPending: 'Claim submitted for staff approval',
      claimFailed: 'Could not submit the claim',
      deleteConfirmTitle: 'Delete vehicle',
      deleteConfirmMessage: 'Are you sure you want to delete vehicle {nopol}?',
      deleted: 'Vehicle deleted successfully',
      deleteFailed: 'Failed to delete vehicle'
    },

    bookings: {
      title: 'Service bookings',
      linkFirst: 'Link your account first to book a service.',
      requestTitle: 'Request a new booking',
      plateNumber: 'Plate number',
      km: 'Odometer (km)',
      kmRequired: 'Odometer reading is required',
      noVehicles: 'No registered vehicles found on your account',
      preferredDateTime: 'Preferred date/time',
      serviceType: 'Service type',
      notes: 'Notes',
      submit: 'Request booking',
      noPlate: 'No plate given',
      generalService: 'General service',
      staffNote: 'Note from shop: {note}',
      none: 'No bookings yet.',
      requested: 'Booking requested',
      requestFailed: 'Could not request booking',
      cancelled: 'Booking cancelled',
      cancelFailed: 'Could not cancel booking',
      status: {
        REQUESTED: 'Requested',
        CONFIRMED: 'Confirmed',
        CONVERTED: 'Accepted',
        REJECTED: 'Rejected',
        CANCELLED: 'Cancelled'
      }
    },

    spk: {
      title: 'Service status',
      linkFirst: 'Link your account first to track your service status.',
      none: 'No service records yet.',
      invoiceTitle: 'Sales invoice',
      downloadPdf: 'Download PDF',
      noInvoice: 'No invoice available for this service yet.',
      invoiceFailed: 'Could not load the invoice',
      status: {
        OPEN: 'Waiting',
        PROSES: 'In progress',
        SELESAI: 'Done',
        BATAL: 'Cancelled'
      }
    },

    linkAccount: {
      title: 'Link your account',
      intro:
        'Verify your identity by entering the plate number (nopol) of your vehicle to find your service record.',
      alreadyLinked: 'Your account is already linked to {name}.',
      plateNumber: 'Plate number (nopol)',
      plateRequired: 'Plate number is required',
      verify: 'Verify plate number',
      notFound: 'No vehicle found with that plate number',
      notFoundOrLinked: 'No unlinked vehicle record found for that plate number',
      plate: 'Plate: {nopol}',
      phone: 'Phone: {phone}',
      confirm: 'This is me, link now',
      requestSubmitted: 'Request submitted for approval',
      submitFailed: 'Could not submit link request',
      skip: 'Skip for now',
      skipped: 'Account not linked yet. You can link it later from the dashboard.'
    },

    unavailable: {
      title: 'Customer portal temporarily unavailable',
      message:
        'Please check back later, or contact us directly for help with your booking or vehicle service.'
    },

    notFound: {
      title: 'Page not found',
      message: 'The page you are looking for does not exist.'
    }
  }
}
