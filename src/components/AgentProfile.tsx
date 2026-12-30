import { useState } from 'react';
import { Award, Check, Mail, Phone } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';

const AGENT_PHOTO = '/assets/aistudio/image_search_1797660524103_309bc24c.jpg';
const USA_PHONE_DISPLAY = '+1 (702) 555-0148';
const USA_PHONE_DIGITS = '17025550148';

const CLAIRE_AWARDS = [
  {
    year: '2025',
    title: 'Top 1% Residential Producer',
    organization: 'Las Vegas Realtors Association',
  },
  {
    year: '2024',
    title: 'Luxury Broker of the Year',
    organization: 'Summerlin Prestige Circle',
  },
  {
    year: '2023',
    title: 'Waterfront Specialist Honor',
    organization: 'Nevada Real Estate Council',
  },
  {
    year: '2022',
    title: 'Client Service Excellence',
    organization: 'Southern Nevada Luxury Forum',
  },
];

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1];

function WhatsAppIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.49 0 .14 5.35.14 11.92c0 2.1.55 4.15 1.59 5.96L0 24l6.29-1.65a11.88 11.88 0 0 0 5.77 1.47h.01c6.57 0 11.92-5.35 11.92-11.92 0-3.18-1.24-6.18-3.47-8.42ZM12.07 21.8h-.01a9.89 9.89 0 0 1-5.04-1.38l-.36-.21-3.73.98 1-3.64-.24-.37a9.87 9.87 0 0 1-1.52-5.26c0-5.46 4.44-9.9 9.91-9.9 2.64 0 5.13 1.03 7 2.9a9.84 9.84 0 0 1 2.9 7c0 5.46-4.44 9.88-9.91 9.88Zm5.43-7.41c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.21 5.09 4.5.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.42.25-.7.25-1.3.17-1.42-.07-.12-.27-.2-.57-.35Z" />
    </svg>
  );
}

interface AgentProfileProps {
  onSendMessage?: (payload: { name: string; phone: string; message: string }) => Promise<void>;
}

export function AgentProfile({ onSendMessage }: AgentProfileProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [showMessageBox, setShowMessageBox] = useState(false);
  const [senderName, setSenderName] = useState('');
  const [senderPhone, setSenderPhone] = useState('');
  const [messageText, setMessageText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  const whatsappHref = `https://wa.me/${USA_PHONE_DIGITS}?text=${encodeURIComponent(
    'Hi Claire, I would like to inquire about your Las Vegas & Summerlin listings.'
  )}`;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senderName.trim().length < 2) {
      setFormError('Enter your name.');
      return;
    }
    if (messageText.trim().length < 5) {
      setFormError('Enter a short message.');
      return;
    }
    setFormError(null);
    setSending(true);
    try {
      if (onSendMessage) {
        await onSendMessage({
          name: senderName.trim(),
          phone: senderPhone.trim(),
          message: messageText.trim(),
        });
      }
      setSent(true);
      setSenderName('');
      setSenderPhone('');
      setMessageText('');
    } catch {
      setFormError('Could not send your message. Please try again.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section aria-label="Lead agent profile" className="pt-12 lg:pt-14">
      <div className="max-w-[1240px] mx-auto px-6 space-y-5">
        {/* Main Agent Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={{ duration: 0.5, ease: EASE_OUT }}
          className="bg-white border border-[#e2e6ea] rounded-xl overflow-hidden"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            {/* Agent Portrait */}
            <div className="lg:col-span-4 bg-[#f1f3f5] min-h-[300px] sm:min-h-[360px] lg:min-h-full overflow-hidden">
              {imgFailed ? (
                <div className="w-full h-full flex items-center justify-center bg-[#1b4332] text-white font-editorial text-4xl font-semibold">
                  CB
                </div>
              ) : (
                <img
                  src={AGENT_PHOTO}
                  alt="Claire Bennett, Managing Broker for Las Vegas and Summerlin"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover object-[58%_top] transition-transform duration-500 ease-out hover:scale-[1.02]"
                />
              )}
            </div>

            {/* Agent Credentials, Stats & Contact Actions */}
            <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div>
                <h2 className="font-editorial text-2xl sm:text-3xl font-semibold tracking-tight text-[#111418]">
                  Claire Bennett
                </h2>
                <p className="text-xs sm:text-sm text-[#525b66] mt-1">
                  Managing Broker · Summerlin, Desert Shores &amp; Summerlin North · NV Lic #B.0148291
                </p>

                {/* Experience & Sales Metrics */}
                <dl className="mt-6 py-5 border-y border-[#e2e6ea] grid grid-cols-3 gap-4 sm:gap-6">
                  <div>
                    <dt className="text-xs text-[#525b66]">Experience</dt>
                    <dd className="font-mono text-xl sm:text-2xl font-medium tabular-nums text-[#111418] mt-0.5">
                      14+ Years
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#525b66]">Total Sales</dt>
                    <dd className="font-mono text-xl sm:text-2xl font-medium tabular-nums text-[#111418] mt-0.5">
                      $185M+
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#525b66]">Homes Sold</dt>
                    <dd className="font-mono text-xl sm:text-2xl font-medium tabular-nums text-[#111418] mt-0.5">
                      260+
                    </dd>
                  </div>
                </dl>
              </div>

              {/* Contact Agent Bar (USA Number + WhatsApp Icon + Quick Message) */}
              <div>
                <div className="flex flex-wrap items-center gap-3">
                  <a
                    href={`tel:+${USA_PHONE_DIGITS}`}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#1b4332] hover:bg-[#143326] text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0"
                  >
                    <Phone className="w-4 h-4" strokeWidth={1.75} />
                    <span>Contact Agent</span>
                    <span className="font-mono text-xs tabular-nums text-white/85 pl-1 border-l border-white/25">
                      {USA_PHONE_DISPLAY}
                    </span>
                  </a>

                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Message Claire Bennett on WhatsApp at ${USA_PHONE_DISPLAY}`}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#25D366] hover:bg-[#1fb858] text-[#0c2916] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <WhatsAppIcon className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setShowMessageBox((prev) => !prev);
                      setSent(false);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#e2e6ea] bg-white hover:bg-[#f8f9fa] text-[#111418] text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-[#1b4332]" strokeWidth={1.75} />
                    <span>Message</span>
                  </button>
                </div>

                {/* Animated Inline Message Drawer */}
                <AnimatePresence>
                  {showMessageBox && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.2, ease: EASE_OUT }}
                      className="mt-4 pt-4 border-t border-[#f1f3f5]"
                    >
                      {sent ? (
                        <div className="flex items-center gap-2 text-sm text-[#1b4332] font-medium">
                          <Check className="w-4 h-4" />
                          <span>Message sent to Claire Bennett ({USA_PHONE_DISPLAY}).</span>
                        </div>
                      ) : (
                        <form onSubmit={handleSend} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5" noValidate>
                          <input
                            type="text"
                            value={senderName}
                            onChange={(e) => setSenderName(e.target.value)}
                            placeholder="Your name"
                            aria-label="Your name"
                            className="sm:col-span-3 h-10 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                            required
                          />
                          <input
                            type="tel"
                            value={senderPhone}
                            onChange={(e) => setSenderPhone(e.target.value)}
                            placeholder="Mobile number (optional)"
                            aria-label="Your mobile number"
                            className="sm:col-span-3 h-10 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm font-mono tabular-nums text-[#111418] placeholder:font-sans placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                          />
                          <input
                            type="text"
                            value={messageText}
                            onChange={(e) => setMessageText(e.target.value)}
                            placeholder="Message for Claire..."
                            aria-label="Message"
                            className="sm:col-span-4 h-10 px-3 rounded-lg bg-[#f8f9fa] border border-[#e2e6ea] text-sm text-[#111418] placeholder:text-[#8c96a2] focus:border-[#1b4332] focus:bg-white focus:outline-none"
                            required
                          />
                          <button
                            type="submit"
                            disabled={sending}
                            className="sm:col-span-2 h-10 px-4 rounded-lg bg-[#1b4332] hover:bg-[#143326] disabled:opacity-60 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
                          >
                            {sending ? 'Sending...' : 'Send'}
                          </button>
                          {formError && (
                            <p className="sm:col-span-12 text-xs font-medium text-[#9b2226]" role="alert">
                              {formError}
                            </p>
                          )}
                        </form>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Claire Bennett Awards Showcase Directly Below Her Profile */}
        <div className="bg-white border border-[#e2e6ea] rounded-xl p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Award className="w-4 h-4 text-[#1b4332]" strokeWidth={1.85} />
            <h3 className="font-editorial text-lg font-semibold text-[#111418]">
              Claire Bennett · Awards &amp; Recognition
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 lg:divide-x lg:divide-[#e2e6ea]">
            {CLAIRE_AWARDS.map((award, index) => (
              <motion.div
                key={award.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.4, delay: index * 0.06, ease: EASE_OUT }}
                className={index > 0 ? 'lg:pl-6' : ''}
              >
                <p className="font-mono text-xs font-medium text-[#1b4332] tabular-nums">
                  {award.year}
                </p>
                <p className="text-sm font-semibold text-[#111418] mt-1 leading-snug">
                  {award.title}
                </p>
                <p className="text-xs text-[#525b66] mt-0.5">
                  {award.organization}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
