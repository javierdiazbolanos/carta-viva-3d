import React, { useState } from 'react';
import {
  createInitialRsvpData,
  DIETARY_OPTIONS,
  getMainCourseTitle,
  hasValidationErrors,
  MAIN_COURSE_OPTIONS,
  resizeCompanionNames,
  RsvpFormData,
  RsvpValidationErrors,
  TRANSPORT_LABELS,
  TransportOption,
  validateRsvpForm,
} from '../utils/rsvpValidation';

interface DemoRsvpFormProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  defaultGuestName?: string;
  paperGrainDataUrl?: string;
  onReplayEnvelope: () => void;
}

export function DemoRsvpForm({
  eyebrow,
  title,
  subtitle,
  defaultGuestName = '',
  paperGrainDataUrl,
  onReplayEnvelope,
}: DemoRsvpFormProps) {
  const [formData, setFormData] = useState<RsvpFormData>(() =>
    createInitialRsvpData(defaultGuestName)
  );
  const [errors, setErrors] = useState<RsvpValidationErrors>({});
  const [submitted, setSubmitted] = useState(false);

  const updateField = <K extends keyof RsvpFormData>(key: K, value: RsvpFormData[K]) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
    if (key in errors) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as keyof RsvpValidationErrors];
        return next;
      });
    }
  };

  const handleGuestCountChange = (count: number) => {
    setFormData((prev) => ({
      ...prev,
      additionalGuests: count,
      companionNames: resizeCompanionNames(prev.companionNames, count),
    }));
    setErrors((prev) => {
      if (!prev.companionNames) return prev;
      const next = { ...prev };
      delete next.companionNames;
      return next;
    });
  };

  const handleCompanionNameChange = (index: number, value: string) => {
    setFormData((prev) => {
      const nextNames = [...prev.companionNames];
      nextNames[index] = value;
      return { ...prev, companionNames: nextNames };
    });
    if (errors.companionNames?.[index]) {
      setErrors((prev) => {
        const comp = { ...(prev.companionNames ?? {}) };
        delete comp[index];
        return {
          ...prev,
          companionNames: Object.keys(comp).length > 0 ? comp : undefined,
        };
      });
    }
  };

  const toggleDietary = (option: string) => {
    setFormData((prev) => {
      const exists = prev.dietaryRestrictions.includes(option);
      return {
        ...prev,
        dietaryRestrictions: exists
          ? prev.dietaryRestrictions.filter((item) => item !== option)
          : [...prev.dietaryRestrictions, option],
      };
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateRsvpForm(formData);
    setErrors(validation);
    if (hasValidationErrors(validation)) {
      return;
    }
    setSubmitted(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cardSurfaceStyle: React.CSSProperties = paperGrainDataUrl
    ? {
        backgroundColor: '#FCFBF8',
        backgroundImage: `linear-gradient(rgba(252,251,248,0.88), rgba(252,251,248,0.88)), url(${paperGrainDataUrl})`,
        backgroundSize: '280px 280px',
      }
    : { backgroundColor: '#FCFBF8' };

  return (
    <article
      style={cardSurfaceStyle}
      className="relative border border-stone-300/80 shadow-[0_24px_60px_-24px_rgba(28,25,23,0.18)] p-3 sm:p-5"
    >
      {/* Inner engraved fine frame */}
      <div className="border border-stone-200/75 px-5 py-9 sm:px-12 sm:py-14">
        {/* Editorial Invitation Header */}
        <header className="text-center pb-9 sm:pb-11 border-b border-stone-200/90">
          <p className="text-[11px] font-medium tracking-[0.22em] text-stone-500 uppercase">
            {eyebrow || 'NOS CASAMOS · 18 DE OCTUBRE'}
          </p>
          <h1 className="font-serif text-[42px] sm:text-[54px] font-normal text-stone-900 leading-[1.08] mt-3.5 text-balance">
            {title || 'Sofía & Mateo'}
          </h1>

          <div className="flex items-center justify-center gap-3 my-5" aria-hidden="true">
            <span className="w-14 h-px bg-stone-300/90" />
            <span className="w-1.5 h-1.5 rotate-45 bg-stone-400/90" />
            <span className="w-14 h-px bg-stone-300/90" />
          </div>

          <p className="font-serif italic text-[20px] sm:text-[23px] text-stone-600">
            {subtitle || 'Hacienda San Gabriel · Ciudad de México'}
          </p>
          <p className="text-[12.5px] text-stone-500 mt-3 tracking-[0.02em]">
            Ceremonia 17:00 h · Recepción 19:00 h · Etiqueta formal
          </p>
        </header>

        {submitted ? (
          /* Confirmation Registered Summary Screen */
          <section aria-live="polite" className="pt-10 space-y-8">
            <div className="text-center max-w-lg mx-auto space-y-2.5">
              <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-stone-500">
                Confirmación registrada
              </p>
              <h2 className="font-serif text-3xl sm:text-4xl font-normal text-stone-900">
                {formData.attendance === 'yes'
                  ? 'Gracias por acompañarnos'
                  : 'Gracias por hacérnoslo saber'}
              </h2>
              <p className="text-sm text-stone-600 leading-relaxed">
                {formData.attendance === 'yes'
                  ? 'Hemos guardado tus datos y preferencias de banquete. Será un privilegio celebrar este día contigo.'
                  : 'Lamentamos que no puedas asistir, pero agradecemos mucho tu pronta respuesta y tus buenos deseos.'}
              </p>
            </div>

            <dl className="border-t border-b border-stone-200/90 divide-y divide-stone-200/75 text-sm">
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-stone-500 font-medium">Invitado principal</dt>
                <dd className="sm:col-span-2 text-stone-900">{formData.fullName}</dd>
              </div>
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-stone-500 font-medium">Correo electrónico</dt>
                <dd className="sm:col-span-2 text-stone-900">{formData.email}</dd>
              </div>
              {formData.phone.trim() && (
                <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                  <dt className="text-stone-500 font-medium">Teléfono</dt>
                  <dd className="sm:col-span-2 text-stone-900">{formData.phone}</dd>
                </div>
              )}
              <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                <dt className="text-stone-500 font-medium">Asistencia</dt>
                <dd className="sm:col-span-2 text-stone-900">
                  {formData.attendance === 'yes'
                    ? 'Sí, asistiré con gusto'
                    : 'Lamentablemente no podré asistir'}
                </dd>
              </div>

              {formData.attendance === 'yes' && (
                <>
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                    <dt className="text-stone-500 font-medium">Acompañantes</dt>
                    <dd className="sm:col-span-2 text-stone-900">
                      {formData.additionalGuests === 0
                        ? 'Sin acompañantes adicionales'
                        : `${formData.additionalGuests} (${formData.companionNames.join(', ')})`}
                    </dd>
                  </div>
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                    <dt className="text-stone-500 font-medium">Plato fuerte</dt>
                    <dd className="sm:col-span-2 text-stone-900">
                      {getMainCourseTitle(formData.mainCourse)}
                    </dd>
                  </div>
                  {(formData.dietaryRestrictions.length > 0 || formData.allergiesNote.trim()) && (
                    <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                      <dt className="text-stone-500 font-medium">Restricciones y alergias</dt>
                      <dd className="sm:col-span-2 text-stone-900">
                        {[
                          ...formData.dietaryRestrictions,
                          formData.allergiesNote.trim(),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </dd>
                    </div>
                  )}
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                    <dt className="text-stone-500 font-medium">Transporte</dt>
                    <dd className="sm:col-span-2 text-stone-900">
                      {TRANSPORT_LABELS[formData.transport]}
                    </dd>
                  </div>
                  {formData.favoriteSong.trim() && (
                    <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                      <dt className="text-stone-500 font-medium">Canción sugerida</dt>
                      <dd className="sm:col-span-2 text-stone-900">{formData.favoriteSong}</dd>
                    </div>
                  )}
                  <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                    <dt className="text-stone-500 font-medium">Tarifa de hospedaje</dt>
                    <dd className="sm:col-span-2 text-stone-900">
                      {formData.requestHotelRate ? 'Sí, enviar código preferencial' : 'No requerido'}
                    </dd>
                  </div>
                </>
              )}

              {formData.message.trim() && (
                <div className="py-3.5 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4">
                  <dt className="text-stone-500 font-medium">Mensaje</dt>
                  <dd className="sm:col-span-2 text-stone-800 italic font-serif text-base">
                    “{formData.message}”
                  </dd>
                </div>
              )}
            </dl>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSubmitted(false)}
                className="w-full sm:w-auto px-5 py-2.5 text-[13px] font-medium border border-stone-300 bg-white text-stone-800 rounded-md hover:border-stone-600 transition-colors cursor-pointer"
              >
                Modificar respuesta
              </button>
              <button
                type="button"
                onClick={onReplayEnvelope}
                className="w-full sm:w-auto px-5 py-2.5 text-[13px] font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 transition-colors cursor-pointer"
              >
                Volver a reproducir el sobre
              </button>
            </div>
          </section>
        ) : (
          /* Long Editorial 4-Section RSVP Form */
          <form onSubmit={handleSubmit} noValidate className="pt-10 space-y-12">
            {hasValidationErrors(errors) && (
              <div
                role="alert"
                className="p-4 border border-rose-300/90 bg-rose-50/80 text-rose-900 text-[13px] rounded-md"
              >
                Revisa los campos señalados antes de enviar tu confirmación.
              </div>
            )}

            {/* Sección 01 — Datos del invitado */}
            <section className="space-y-5">
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400 uppercase">
                  Sección 01
                </p>
                <h2 className="font-serif text-[26px] font-normal text-stone-900 mt-0.5">
                  Datos del invitado
                </h2>
              </div>

              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="rsvp-full-name"
                    className="block text-[13px] font-medium text-stone-700 mb-1.5"
                  >
                    Nombre completo <span className="text-stone-400">*</span>
                  </label>
                  <input
                    id="rsvp-full-name"
                    type="text"
                    required
                    value={formData.fullName}
                    onChange={(e) => updateField('fullName', e.target.value)}
                    placeholder="Ej. Javier Díaz Bolaños"
                    aria-invalid={Boolean(errors.fullName)}
                    className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none ${
                      errors.fullName
                        ? 'border-rose-500 focus:border-rose-600'
                        : 'border-stone-300/90 focus:border-stone-900'
                    }`}
                  />
                  {errors.fullName && (
                    <p role="alert" className="mt-1.5 text-xs text-rose-700">
                      {errors.fullName}
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="rsvp-email"
                      className="block text-[13px] font-medium text-stone-700 mb-1.5"
                    >
                      Correo electrónico <span className="text-stone-400">*</span>
                    </label>
                    <input
                      id="rsvp-email"
                      type="email"
                      required
                      value={formData.email}
                      onChange={(e) => updateField('email', e.target.value)}
                      placeholder="nombre@correo.com"
                      aria-invalid={Boolean(errors.email)}
                      className={`w-full px-3.5 py-2.5 text-sm bg-white border rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none ${
                        errors.email
                          ? 'border-rose-500 focus:border-rose-600'
                          : 'border-stone-300/90 focus:border-stone-900'
                      }`}
                    />
                    {errors.email && (
                      <p role="alert" className="mt-1.5 text-xs text-rose-700">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="rsvp-phone"
                      className="block text-[13px] font-medium text-stone-700 mb-1.5"
                    >
                      Teléfono de contacto
                    </label>
                    <input
                      id="rsvp-phone"
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => updateField('phone', e.target.value)}
                      placeholder="+52 55 0000 0000"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </div>
              </div>
            </section>

            <hr className="border-stone-200/80" />

            {/* Sección 02 — Confirmación de asistencia */}
            <section className="space-y-5">
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400 uppercase">
                  Sección 02
                </p>
                <h2 className="font-serif text-[26px] font-normal text-stone-900 mt-0.5">
                  Confirmación de asistencia
                </h2>
              </div>

              <fieldset className="space-y-3">
                <legend className="text-[13px] font-medium text-stone-700 mb-2">
                  ¿Nos acompañarás en nuestra boda? <span className="text-stone-400">*</span>
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label
                    className={`flex items-center gap-3 p-4 border rounded-md cursor-pointer transition-colors ${
                      formData.attendance === 'yes'
                        ? 'border-stone-900 bg-stone-100/70'
                        : 'border-stone-300/90 bg-white hover:border-stone-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name="attendance"
                      value="yes"
                      checked={formData.attendance === 'yes'}
                      onChange={() => updateField('attendance', 'yes')}
                      className="accent-stone-900 w-4 h-4"
                    />
                    <span className="text-sm font-medium text-stone-900">
                      Sí, asistiré con gusto
                    </span>
                  </label>

                  <label
                    className={`flex items-center gap-3 p-4 border rounded-md cursor-pointer transition-colors ${
                      formData.attendance === 'no'
                        ? 'border-stone-900 bg-stone-100/70'
                        : 'border-stone-300/90 bg-white hover:border-stone-500'
                    }`}
                  >
                    <input
                      type="radio"
                      name="attendance"
                      value="no"
                      checked={formData.attendance === 'no'}
                      onChange={() => updateField('attendance', 'no')}
                      className="accent-stone-900 w-4 h-4"
                    />
                    <span className="text-sm font-medium text-stone-900">
                      Lamentablemente no podré asistir
                    </span>
                  </label>
                </div>
                {errors.attendance && (
                  <p role="alert" className="text-xs text-rose-700">
                    {errors.attendance}
                  </p>
                )}
              </fieldset>

              {formData.attendance === 'yes' && (
                <div className="space-y-4 pt-2">
                  <div>
                    <label
                      htmlFor="rsvp-guests-count"
                      className="block text-[13px] font-medium text-stone-700 mb-1.5"
                    >
                      Acompañantes adicionales
                    </label>
                    <select
                      id="rsvp-guests-count"
                      value={formData.additionalGuests}
                      onChange={(e) => handleGuestCountChange(Number(e.target.value))}
                      className="w-full sm:w-64 px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                    >
                      <option value={0}>0 — Asistiré solo(a)</option>
                      <option value={1}>1 acompañante adicional</option>
                      <option value={2}>2 acompañantes adicionales</option>
                      <option value={3}>3 acompañantes adicionales</option>
                      <option value={4}>4 acompañantes adicionales</option>
                    </select>
                  </div>

                  {formData.additionalGuests > 0 && (
                    <div className="space-y-3 pt-1">
                      {formData.companionNames.map((companion, idx) => (
                        <div key={idx}>
                          <label
                            htmlFor={`rsvp-companion-${idx}`}
                            className="block text-[12.5px] font-medium text-stone-700 mb-1"
                          >
                            Nombre del acompañante {idx + 1}{' '}
                            <span className="text-stone-400">*</span>
                          </label>
                          <input
                            id={`rsvp-companion-${idx}`}
                            type="text"
                            required
                            value={companion}
                            onChange={(e) => handleCompanionNameChange(idx, e.target.value)}
                            placeholder={`Nombre completo del acompañante ${idx + 1}`}
                            aria-invalid={Boolean(errors.companionNames?.[idx])}
                            className={`w-full px-3.5 py-2 text-sm bg-white border rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none ${
                              errors.companionNames?.[idx]
                                ? 'border-rose-500 focus:border-rose-600'
                                : 'border-stone-300/90 focus:border-stone-900'
                            }`}
                          />
                          {errors.companionNames?.[idx] && (
                            <p role="alert" className="mt-1 text-xs text-rose-700">
                              {errors.companionNames[idx]}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Sección 03 — Banquete y preferencias alimentarias (visible si asiste) */}
            {formData.attendance === 'yes' && (
              <>
                <hr className="border-stone-200/80" />
                <section className="space-y-6">
                  <div>
                    <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400 uppercase">
                      Sección 03
                    </p>
                    <h2 className="font-serif text-[26px] font-normal text-stone-900 mt-0.5">
                      Banquete y preferencias alimentarias
                    </h2>
                  </div>

                  <fieldset className="space-y-3">
                    <legend className="text-[13px] font-medium text-stone-700 mb-2">
                      Selección de plato fuerte <span className="text-stone-400">*</span>
                    </legend>
                    <div className="space-y-2.5">
                      {MAIN_COURSE_OPTIONS.map((course) => {
                        const selected = formData.mainCourse === course.id;
                        return (
                          <label
                            key={course.id}
                            className={`flex items-start gap-3.5 p-4 border rounded-md cursor-pointer transition-colors ${
                              selected
                                ? 'border-stone-900 bg-stone-100/70'
                                : 'border-stone-300/90 bg-white hover:border-stone-500'
                            }`}
                          >
                            <input
                              type="radio"
                              name="mainCourse"
                              value={course.id}
                              checked={selected}
                              onChange={() => updateField('mainCourse', course.id)}
                              className="accent-stone-900 w-4 h-4 mt-1 shrink-0"
                            />
                            <div>
                              <span className="block font-serif text-[19px] font-medium text-stone-900 leading-snug">
                                {course.title}
                              </span>
                              <span className="block text-[12.5px] text-stone-500 mt-0.5 leading-relaxed">
                                {course.description}
                              </span>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    {errors.mainCourse && (
                      <p role="alert" className="text-xs text-rose-700">
                        {errors.mainCourse}
                      </p>
                    )}
                  </fieldset>

                  <div>
                    <span className="block text-[13px] font-medium text-stone-700 mb-2.5">
                      Restricciones alimentarias
                    </span>
                    <div className="flex flex-wrap gap-x-5 gap-y-2.5">
                      {DIETARY_OPTIONS.map((opt) => (
                        <label
                          key={opt}
                          className="inline-flex items-center gap-2 text-[13px] text-stone-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={formData.dietaryRestrictions.includes(opt)}
                            onChange={() => toggleDietary(opt)}
                            className="accent-stone-900 w-4 h-4"
                          />
                          {opt}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="rsvp-allergies"
                      className="block text-[13px] font-medium text-stone-700 mb-1.5"
                    >
                      Alergias o notas adicionales para cocina
                    </label>
                    <input
                      id="rsvp-allergies"
                      type="text"
                      value={formData.allergiesNote}
                      onChange={(e) => updateField('allergiesNote', e.target.value)}
                      placeholder="Indícanos cualquier alergia severa o consideración especial"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                    />
                  </div>
                </section>
              </>
            )}

            <hr className="border-stone-200/80" />

            {/* Sección 04 — Transporte y mensaje personal */}
            <section className="space-y-5">
              <div>
                <p className="text-[11px] font-medium tracking-[0.18em] text-stone-400 uppercase">
                  Sección 04
                </p>
                <h2 className="font-serif text-[26px] font-normal text-stone-900 mt-0.5">
                  Transporte y mensaje personal
                </h2>
              </div>

              {formData.attendance !== 'no' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label
                        htmlFor="rsvp-transport"
                        className="block text-[13px] font-medium text-stone-700 mb-1.5"
                      >
                        Transporte desde el hotel sede
                      </label>
                      <select
                        id="rsvp-transport"
                        value={formData.transport}
                        onChange={(e) =>
                          updateField('transport', e.target.value as TransportOption)
                        }
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 focus:outline-none focus:border-stone-900"
                      >
                        <option value="hotel-shuttle">
                          Sí, autobús desde el hotel sede (16:15 h)
                        </option>
                        <option value="own-car">Llegaré por mi cuenta (valet parking)</option>
                        <option value="none">Aún por confirmar</option>
                      </select>
                    </div>

                    <div>
                      <label
                        htmlFor="rsvp-song"
                        className="block text-[13px] font-medium text-stone-700 mb-1.5"
                      >
                        Canción que no puede faltar
                      </label>
                      <input
                        id="rsvp-song"
                        type="text"
                        value={formData.favoriteSong}
                        onChange={(e) => updateField('favoriteSong', e.target.value)}
                        placeholder="Artista — Título de la canción"
                        className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-start gap-2.5 text-[13px] text-stone-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={formData.requestHotelRate}
                      onChange={(e) => updateField('requestHotelRate', e.target.checked)}
                      className="accent-stone-900 w-4 h-4 mt-0.5"
                    />
                    <span>
                      Deseo recibir el código de tarifa preferencial de hospedaje en el hotel sede.
                    </span>
                  </label>
                </div>
              )}

              <div>
                <label
                  htmlFor="rsvp-message"
                  className="block text-[13px] font-medium text-stone-700 mb-1.5"
                >
                  Mensaje para los anfitriones
                </label>
                <textarea
                  id="rsvp-message"
                  rows={4}
                  value={formData.message}
                  onChange={(e) => updateField('message', e.target.value)}
                  placeholder="Comparte unas palabras o buenos deseos para Sofía y Mateo..."
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-300/90 rounded-md text-stone-900 placeholder:text-stone-400 focus:outline-none focus:border-stone-900 resize-y"
                />
              </div>
            </section>

            {/* Submit Bar */}
            <div className="pt-4 border-t border-stone-200/90 flex flex-col sm:flex-row items-center justify-between gap-4">
              <p className="text-xs text-stone-500">
                Favor de confirmar antes del 20 de septiembre.
              </p>
              <button
                type="submit"
                className="w-full sm:w-auto px-7 py-3 text-[13.5px] font-medium bg-stone-900 text-stone-50 rounded-md hover:bg-stone-800 transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-900"
              >
                Confirmar asistencia
              </button>
            </div>
          </form>
        )}
      </div>
    </article>
  );
}
