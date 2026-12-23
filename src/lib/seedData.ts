import { count } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  businessSettings,
  galleryImages,
  services,
  staff,
  testimonials,
  workingHours,
} from '../db/schema.ts';

// Generated architectural visuals — replaceable via Admin Dashboard > Gallery
const IMG_HERO = '/src/assets/images/hero_dental_suite_1797999456847.jpg';
const IMG_ALIGNERS = '/src/assets/images/service_aligners_1797999454659.jpg';
const IMG_LASER = '/src/assets/images/service_laser_1797999456868.jpg';
const IMG_IMPLANTS = '/src/assets/images/service_implants_1797999457401.jpg';
const IMG_CONSULT = '/src/assets/images/service_whitening_1797999458351.jpg';
const IMG_LOUNGE = '/src/assets/images/clinic_lounge_1797999459376.jpg';

export async function ensureClinicSeeded(): Promise<void> {
  // 1. Business settings (single row id = 1)
  const existingSettings = await db.select({ total: count() }).from(businessSettings);
  if ((existingSettings[0]?.total ?? 0) === 0) {
    const coreValues = [
      {
        title: 'Airway & Neuromuscular Focus',
        description:
          'Treatment planning evaluates jaw harmony, breathing patterns, and long-term bite stability rather than isolated symptoms.',
      },
      {
        title: 'Visual Patient Clarity',
        description:
          'Diagnoses and treatment roadmaps are explained step by step with clinical imaging so every decision feels informed and calm.',
      },
      {
        title: 'Minimally Invasive Precision',
        description:
          'Digital 3D intraoral scanning, clear aligners, and laser protocols reduce chair time, drilling, and recovery discomfort.',
      },
    ];

    await db
      .insert(businessSettings)
      .values({
        id: 1,
        name: 'Smile Architect Dental Clinic',
        tagline: 'Specialized Orthodontics, Clear Aligners, Laser & TMJ Care',
        category: 'Multi-Specialty Dental & Orthodontic Clinic',
        address: '428, 7th Main Road, 9th Cross, 2nd Block, Jayanagar',
        landmark: 'Near Veena Musicals / Behind Bangalore Hospital',
        city: 'Bengaluru',
        state: 'Karnataka',
        postalCode: '560011',
        country: 'India',
        latitude: '12.9395216',
        longitude: '77.5817241',
        googleMapsUrl: 'https://maps.app.goo.gl/WGjGEPJmazmPha1Q7',
        phoneMobile: '+91 86606 45010',
        phoneLandline: '080-26560739',
        phoneEmergency: '+91 98450 20520',
        whatsappNumber: '918660645010',
        email: 'drgirishpv@gmail.com',
        description:
          'A calm, technology-driven multi-specialty dental and orthodontic center in Jayanagar, Bengaluru, led by Dr. Girish P.V. (BDS, MDS) specializing in invisible aligners, laser dentistry, implants, neuromuscular TMJ care, and sleep apnea therapy.',
        aboutStory:
          'Guided by the philosophy "Let\'s Smile Inside and Out," Smile Architect Dental Clinic serves families across Jayanagar and South Bengaluru with orthodontic precision and conservative, patient-first care. Over two decades of clinical practice, Dr. Girish P.V. has brought together clear aligner orthodontics, laser-assisted dentistry, neuromuscular TMJ management, and dental sleep medicine under one roof.',
        mission:
          'To deliver accurate, transparent, and comfortable dental care that balances facial aesthetics, healthy bite mechanics, and long-term oral wellbeing.',
        valuesText: JSON.stringify(coreValues),
        ratingText: '4.9',
        reviewCountText: '600+ public patient reviews across directories',
        timezone: 'Asia/Kolkata',
        cancellationNoticeHours: 24,
        bookingAdvanceDays: 60,
        slotIntervalMinutes: 30,
      })
      .onConflictDoNothing();
  }

  // 2. Working hours (Mon-Sat split sessions, Sunday closed)
  const existingHours = await db.select({ total: count() }).from(workingHours);
  if ((existingHours[0]?.total ?? 0) === 0) {
    const days = [
      { dayOfWeek: 0, dayName: 'Sunday', isClosed: true },
      { dayOfWeek: 1, dayName: 'Monday', isClosed: false },
      { dayOfWeek: 2, dayName: 'Tuesday', isClosed: false },
      { dayOfWeek: 3, dayName: 'Wednesday', isClosed: false },
      { dayOfWeek: 4, dayName: 'Thursday', isClosed: false },
      { dayOfWeek: 5, dayName: 'Friday', isClosed: false },
      { dayOfWeek: 6, dayName: 'Saturday', isClosed: false },
    ];
    for (const d of days) {
      await db
        .insert(workingHours)
        .values({
          dayOfWeek: d.dayOfWeek,
          dayName: d.dayName,
          isClosed: d.isClosed,
          morningStart: '10:30',
          morningEnd: '13:00',
          eveningStart: '16:30',
          eveningEnd: '19:30',
        })
        .onConflictDoNothing();
    }
  }

  // 3. Staff members (verified principal clinician; admin can add associate doctors)
  const existingStaff = await db.select({ total: count() }).from(staff);
  if ((existingStaff[0]?.total ?? 0) === 0) {
    await db.insert(staff).values([
      {
        name: 'Dr. Girish P.V.',
        title: 'BDS, MDS · Principal Orthodontist',
        specialty: 'Orthodontics, Clear Aligners, Neuromuscular TMJ & Sleep Medicine',
        bio: 'With over 20 years of clinical experience in South Bengaluru, Dr. Girish P.V. combines digital clear aligner orthodontics, dentofacial orthopedics, neuromuscular jaw therapy, and airway-focused dental sleep medicine.',
        experience: '20+ years clinical experience',
        isActive: true,
        displayOrder: 1,
      },
    ]);
  }

  // 4. Services (verified treatments offered by Smile Architect; prices only listed where publicly verified)
  const existingServices = await db.select({ total: count() }).from(services);
  if ((existingServices[0]?.total ?? 0) === 0) {
    await db.insert(services).values([
      {
        name: 'Specialist Dental Consultation',
        category: 'Diagnostics',
        description:
          'Comprehensive oral examination, bite and airway assessment, and visual walkthrough of personalized treatment options with Dr. Girish P.V.',
        priceInr: 500,
        priceLabel: '₹500',
        durationMinutes: 30,
        imageUrl: IMG_CONSULT,
        isFeatured: true,
        isActive: true,
        displayOrder: 1,
      },
      {
        name: 'Invisible Clear Aligners & Invisalign',
        category: 'Orthodontics',
        description:
          'Discreet, custom-fabricated clear aligner therapy planned with 3D digital intraoral scanning for predictable tooth alignment across teens and adults.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 45,
        imageUrl: IMG_ALIGNERS,
        isFeatured: true,
        isActive: true,
        displayOrder: 2,
      },
      {
        name: 'Laser Dental Treatments & Gum Surgery (LANAP)',
        category: 'Laser Dentistry',
        description:
          'Minimally invasive soft and hard tissue laser procedures, including LANAP laser gum therapy for comfortable periodontal care and faster healing.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 60,
        imageUrl: IMG_LASER,
        isFeatured: true,
        isActive: true,
        displayOrder: 3,
      },
      {
        name: 'Dental Implants & Prosthetics',
        category: 'Restorative',
        description:
          'Biocompatible titanium dental implants paired with custom-shaded zirconia crowns and prosthetic restorations designed for durable function.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 60,
        imageUrl: IMG_IMPLANTS,
        isFeatured: true,
        isActive: true,
        displayOrder: 4,
      },
      {
        name: 'Cosmetic Dentistry & Smile Makeover',
        category: 'Aesthetics',
        description:
          'Tailored smile design combining laser tooth whitening, conservative bonding, and proportional aesthetics suited to natural facial contours.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 45,
        imageUrl: IMG_HERO,
        isFeatured: false,
        isActive: true,
        displayOrder: 5,
      },
      {
        name: 'TMJ Therapy & Pain Management',
        category: 'TMJ & Sleep',
        description:
          'Neuromuscular evaluation and targeted oral appliance therapy for jaw clicking, facial tension, chronic headaches, and bite imbalances.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 60,
        imageUrl: IMG_CONSULT,
        isFeatured: false,
        isActive: true,
        displayOrder: 6,
      },
      {
        name: 'Snoring & Sleep Apnea Treatment',
        category: 'TMJ & Sleep',
        description:
          'Airway-centered dental sleep medicine offering custom mandibular advancement devices for snoring and mild-to-moderate obstructive sleep apnea.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 45,
        imageUrl: IMG_ALIGNERS,
        isFeatured: false,
        isActive: true,
        displayOrder: 7,
      },
      {
        name: 'Pediatric Drill-Less Laser Dentistry',
        category: 'Pediatric',
        description:
          'Gentle, child-friendly dental treatments using precision laser technology to minimize noise, vibration, and dental anxiety for younger patients.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 30,
        imageUrl: IMG_LASER,
        isFeatured: false,
        isActive: true,
        displayOrder: 8,
      },
      {
        name: 'Root Canal Treatment (RCT)',
        category: 'Restorative',
        description:
          'Careful endodontic preservation of compromised natural teeth with modern rotary instrumentation, radiographic accuracy, and restorative sealing.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 60,
        imageUrl: IMG_IMPLANTS,
        isFeatured: false,
        isActive: true,
        displayOrder: 9,
      },
      {
        name: 'PRF Therapy for Facial Esthetics & Rejuvenation',
        category: 'Aesthetics',
        description:
          'Autologous platelet-rich fibrin protocols supporting natural tissue rejuvenation in facial esthetics and regenerative oral applications.',
        priceInr: null,
        priceLabel: 'Price on consultation',
        durationMinutes: 45,
        imageUrl: IMG_LOUNGE,
        isFeatured: false,
        isActive: true,
        displayOrder: 10,
      },
    ]);
  }

  // 5. Gallery images (clearly marked as representative editorial visuals replaceable via Admin)
  const existingGallery = await db.select({ total: count() }).from(galleryImages);
  if ((existingGallery[0]?.total ?? 0) === 0) {
    await db.insert(galleryImages).values([
      {
        title: 'Primary Treatment Suite',
        category: 'Clinic Interiors',
        imageUrl: IMG_HERO,
        caption: 'Representative suite visual — upload actual clinic photos from the Admin Dashboard.',
        isPlaceholder: true,
        displayOrder: 1,
      },
      {
        title: 'Reception & Patient Lounge',
        category: 'Clinic Interiors',
        imageUrl: IMG_LOUNGE,
        caption: 'Representative lounge visual — upload actual clinic photos from the Admin Dashboard.',
        isPlaceholder: true,
        displayOrder: 2,
      },
      {
        title: 'Digital Consultation Desk',
        category: 'Technology',
        imageUrl: IMG_CONSULT,
        caption: 'Visual treatment planning & 3D intraoral scan walkthrough.',
        isPlaceholder: true,
        displayOrder: 3,
      },
      {
        title: 'Clear Aligner Trays',
        category: 'Orthodontics',
        imageUrl: IMG_ALIGNERS,
        caption: 'Custom removable orthodontic aligner representation.',
        isPlaceholder: true,
        displayOrder: 4,
      },
      {
        title: 'Laser Clinical Instruments',
        category: 'Technology',
        imageUrl: IMG_LASER,
        caption: 'Precision laser instrumentation representation.',
        isPlaceholder: true,
        displayOrder: 5,
      },
      {
        title: 'Zirconia & Implant Restorations',
        category: 'Restorative',
        imageUrl: IMG_IMPLANTS,
        caption: 'Ceramic crown and titanium fixture craft representation.',
        isPlaceholder: true,
        displayOrder: 6,
      },
    ]);
  }

  // 6. Testimonials (transparently reflects verified public review themes; editable in Admin)
  const existingTestimonials = await db.select({ total: count() }).from(testimonials);
  if ((existingTestimonials[0]?.total ?? 0) === 0) {
    await db.insert(testimonials).values([
      {
        authorName: 'Placeholder — Replace with Verified Google Review',
        treatment: 'Clear Aligners & Orthodontics',
        rating: 5,
        quote:
          'Public patient reviews consistently note how thoroughly Dr. Girish explains orthodontic diagnoses and aligner milestones using clinical photos and videos before starting treatment.',
        source: 'Summary of public directory themes (Editable in Admin)',
        isPlaceholder: true,
        isVisible: true,
        displayOrder: 1,
      },
      {
        authorName: 'Placeholder — Replace with Verified Google Review',
        treatment: 'TMJ & Neuromuscular Care',
        rating: 5,
        quote:
          'Patients frequently commend the calm, unhurried consultations and the clinic\'s methodical approach to jaw comfort, bite alignment, and anxiety-free appointments.',
        source: 'Summary of public directory themes (Editable in Admin)',
        isPlaceholder: true,
        isVisible: true,
        displayOrder: 2,
      },
      {
        authorName: 'Placeholder — Replace with Verified Google Review',
        treatment: 'Clinic Environment & Hygiene',
        rating: 5,
        quote:
          'Feedback across Google and Justdial highlights the clinic\'s clean, modern environment and helpful staff across both morning and evening consultation sessions.',
        source: 'Summary of public directory themes (Editable in Admin)',
        isPlaceholder: true,
        isVisible: true,
        displayOrder: 3,
      },
    ]);
  }
}
