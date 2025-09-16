import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { ArrowLeft, Camera, HelpCircle, Upload, Search, Mail, Settings, Home, ChevronDown, ChevronUp } from "lucide-react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useQuery } from "@tanstack/react-query";
import { UserProfile } from "@/types/contact";

// FAQ data structure
const faqData = [
  {
    category: "Getting Started",
    emoji: "🟩",
    questions: [
      {
        question: "📸 How do I scan a business card?",
        answer: "To scan, tap the gold **Start Scanning** button on the Home tab. Hold the card inside the frame and tap the capture button. OCR will extract contact details automatically.",
        actionButton: { text: "Go to Scan", link: "/camera" }
      },
      {
        question: "📝 What if the OCR doesn't extract the data correctly?",
        answer: "Tap the contact to **edit** any incorrect fields manually. The app automatically marks edited contacts as verified. You can also retake the photo for better quality.",
        actionButton: { text: "View Contacts", link: "/contacts" }
      }
    ]
  },
  {
    category: "Email Feature",
    emoji: "✉️",
    questions: [
      {
        question: "📤 How do I send an email?",
        answer: "Tap a saved contact → click \"Send Personalized Email.\" The app will open your device's default email client with a pre-filled, personalized message that you can customize before sending.",
        actionButton: { text: "Email Settings", link: "/settings" }
      },
      {
        question: "🚫 Why didn't my email go through?",
        answer: "Ensure your default email app is configured on your device. Double-check the recipient's email address. If the email doesn't open, try setting a different app as your default email client.",
        actionButton: { text: "Contact Support", action: "support" }
      },
      {
        question: "✍️ Can I edit the email content?",
        answer: "The app opens your default email client with a personalized template that you can fully customize before sending. You can edit the subject, message, and inspirational quote to make it your own.",
        actionButton: { text: "📧 Go to Settings", link: "/settings" }
      }
    ]
  },
  {
    category: "Troubleshooting", 
    emoji: "🔧",
    questions: [
      {
        question: "🛑 What should I do if the scan fails?",
        answer: "Make sure the card is well-lit, flat, and fully visible in the camera frame. Clean your camera lens and try again. You can also upload an image from your gallery.",
        actionButton: { text: "Try Scanning", link: "/camera" }
      },
      {
        question: "📨 Why is the email bouncing back?",
        answer: "The recipient's email address might be invalid or their server may be blocking emails. You'll see error notifications if delivery fails. Try contacting them through other means.",
        actionButton: { text: "Contact Support", action: "support" }
      },
      {
        question: "📱 Does this app work on iOS and Android devices?",
        answer: "Yes! This is a web-based app that works on all operating systems including iOS, Android, Windows, Mac, and Linux. Access it through any modern browser (Safari, Chrome, Firefox). No app store download required - it works directly in your mobile browser with full camera and email functionality.",
        actionButton: { text: "Try Now", link: "/camera" }
      }
    ]
  },
  {
    category: "Billing & Credits",
    emoji: "💳", 
    questions: [
      {
        question: "💰 How does the credit system work?",
        answer: "You start with 10 free trial credits. Each business card scan uses 1 credit. When you run low, purchase credit packs that never expire: Micro ($4.99/30 scans), Growth ($17.99/250 scans), Power ($59.99/1000 scans), or Enterprise ($129.99/3250 scans).",
        actionButton: { text: "Buy Credit Packs", link: "/billing" }
      },
      {
        question: "🔄 What is auto-reload and how do I save 10%?",
        answer: "Auto-reload automatically purchases more credits when you reach 5 or fewer remaining. You save 10% on all credit packs with auto-reload: Micro $4.49 (save $0.50), Growth $16.19 (save $1.80), Power $53.99 (save $6.00), Enterprise $116.99 (save $13.00). Set up a payment method in Settings to enable this money-saving feature.",
        actionButton: { text: "Enable Auto-Reload", link: "/billing" }
      },
      {
        question: "📊 What happens when I run out of credits?",
        answer: "Scanning is disabled at 0 credits, but you can still view contacts and export data. Email sending is also paused until you purchase more credits. Simply buy a credit pack to continue scanning business cards.",
        actionButton: { text: "Check Balance", link: "/settings" }
      }
    ]
  },
  {
    category: "Data & Privacy",
    emoji: "🔐",
    questions: [
      {
        question: "🔒 Where is my contact data stored?",
        answer: "All contact data is securely stored in an encrypted PostgreSQL database. Your data stays private and you can export it anytime as CSV files.",
        actionButton: { text: "Export Data", link: "/contacts" }
      },
      {
        question: "❌ Is my data shared with third parties?",
        answer: "No. Your data is never shared with or sold to third parties. The app uses your device's built-in email client, so no third-party services access your personal information.",
        actionButton: { text: "Privacy Settings", link: "/settings" }
      }
    ]
  },
  {
    category: "Customization",
    emoji: "🎨",
    questions: [
      {
        question: "🎨 How do I change the inspirational quote in emails?",
        answer: "The app opens your default email client with a personalized template that you can fully customize before sending. You can edit the subject, message, and inspirational quote to make it your own.",
        actionButton: { text: "📧 Go to Settings", link: "/settings" }
      },
      {
        question: "🖊️ Can I edit contact info later?",
        answer: "Yes! Tap on any contact → \"Edit\" → Make changes → Save. Editing automatically marks contacts as verified and improves future email accuracy.",
        actionButton: { text: "View Contacts", link: "/contacts" }
      }
    ]
  }
];

export default function Help() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [email, setEmail] = useState("");
  const [screenshot, setScreenshot] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [activeView, setActiveView] = useState<"support" | "faq">("faq");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedSections, setExpandedSections] = useState<Set<string>>(
    new Set(faqData.map(section => section.category))
  );
  const [expandedQuestions, setExpandedQuestions] = useState<Set<string>>(new Set());

  // Fetch user profile for email auto-population
  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
    enabled: activeView === "support"
  });

  // Auto-populate email from profile when switching to support view or when profile loads
  useEffect(() => {
    if (activeView === "support" && profile?.email && !email) {
      setEmail(profile.email);
    }
  }, [activeView, profile?.email, email]);

  // Filter FAQs based on search query
  const filteredFAQs = faqData.map(section => ({
    ...section,
    questions: section.questions.filter(q => 
      q.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      q.answer.toLowerCase().includes(searchQuery.toLowerCase())
    )
  })).filter(section => section.questions.length > 0);

  const toggleSection = (category: string) => {
    const newExpanded = new Set(expandedSections);
    if (newExpanded.has(category)) {
      newExpanded.delete(category);
    } else {
      newExpanded.add(category);
    }
    setExpandedSections(newExpanded);
  };

  const toggleQuestion = (questionId: string) => {
    const newExpanded = new Set(expandedQuestions);
    if (newExpanded.has(questionId)) {
      newExpanded.delete(questionId);
    } else {
      newExpanded.add(questionId);
    }
    setExpandedQuestions(newExpanded);
  };

  const handleActionClick = (action: any) => {
    if (action.link) {
      setLocation(action.link);
    } else if (action.action === "support") {
      setActiveView("support");
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast({
          title: "File too large",
          description: "Please choose an image smaller than 5MB",
          variant: "destructive"
        });
        return;
      }

      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast({
          title: "Invalid file type",
          description: "Please choose an image file",
          variant: "destructive"
        });
        return;
      }

      setScreenshot(file);
    }
  };

  const handleSubmit = async () => {
    if (!category || !description.trim()) {
      toast({
        title: "Missing information",
        description: "Please select a category and describe your issue",
        variant: "destructive"
      });
      return;
    }

    // Check if email is required (when no profile email exists)
    if (!profile?.email && !email.trim()) {
      toast({
        title: "Email required",
        description: "Please provide your email address for support replies",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // Generate mailto URL for support request
      const userEmail = profile?.email || email.trim();
      const subject = `[SUPPORT TICKET] ${category}`;
      const body = `New Support Request

Category: ${category}
Reply Email: ${userEmail}

Description:
${description}

${screenshot ? `Screenshot attached: ${screenshot.name} (Note: Please attach this file when sending)` : 'No screenshot attached'}

Submitted at: ${new Date().toLocaleString()}`;

      // Create mailto URL
      const encodedSubject = encodeURIComponent(subject);
      const encodedBody = encodeURIComponent(body);
      const mailtoUrl = `mailto:support@realatable.io?subject=${encodedSubject}&body=${encodedBody}`;

      // Open mailto link
      window.location.href = mailtoUrl;

      toast({
        title: "Opening your email client...",
        description: "Your support request is ready to send!"
      });

      // Reset form
      setCategory("");
      setDescription("");
      setEmail("");
      setScreenshot(null);
      
      // Clear file input
      const fileInput = document.getElementById('screenshot-input') as HTMLInputElement;
      if (fileInput) fileInput.value = '';

    } catch (error) {
      console.error('Support request error:', error);
      toast({
        title: "Failed to open email",
        description: "Please ensure you have an email client configured",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleViewFAQs = () => {
    setActiveView("faq");
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <div className="bg-primary text-primary-foreground p-4">
        <div className="flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setLocation("/my-card")}
            className="text-primary-foreground hover:bg-primary-foreground/20"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-oswald text-xl font-bold">
            {activeView === "faq" ? "📖 FAQ & Quick Help" : "Help"}
          </h1>
          <div className="w-10" /> {/* Spacer for centering */}
        </div>
      </div>
      <div className="p-4 pb-24">
        {/* View Toggle Buttons */}
        <div className="flex gap-2 mb-6">
          <Button
            variant={activeView === "faq" ? "default" : "outline"}
            onClick={() => setActiveView("faq")}
            className="flex-1"
          >
            📚 FAQs
          </Button>
          <Button
            variant={activeView === "support" ? "default" : "outline"}
            onClick={() => setActiveView("support")}
            className="flex-1"
          >
            💬 Contact Support
          </Button>
        </div>

        {/* FAQ View */}
        {activeView === "faq" && (
          <>
            {/* Search Bar */}
            <Card className="mb-6">
              <CardContent className="p-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
                  <Input
                    placeholder="🔍 Search FAQs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </CardContent>
            </Card>

            {/* FAQ Sections */}
            <div className="space-y-4">
              {filteredFAQs.map((section) => (
                <Card key={section.category}>
                  <CardContent className="p-0">
                    {/* Section Header */}
                    <Button
                      variant="ghost"
                      onClick={() => toggleSection(section.category)}
                      className="w-full justify-between p-4 h-auto"
                    >
                      <span className="text-lg font-semibold text-gray-900">
                        {section.emoji} {section.category}
                      </span>
                      {expandedSections.has(section.category) ? 
                        <ChevronUp className="h-4 w-4" /> : 
                        <ChevronDown className="h-4 w-4" />
                      }
                    </Button>

                    {/* Section Questions */}
                    {expandedSections.has(section.category) && (
                      <div className="px-4 pb-4 space-y-2">
                        {section.questions.map((faq, index) => {
                          const questionId = `${section.category}-${index}`;
                          const isExpanded = expandedQuestions.has(questionId);
                          
                          return (
                            <div key={questionId} className="border rounded-lg">
                              {/* Question */}
                              <Button
                                variant="ghost"
                                onClick={() => toggleQuestion(questionId)}
                                className="w-full justify-between p-3 h-auto text-left"
                              >
                                <span className="text-gray-800">{faq.question}</span>
                                {isExpanded ? 
                                  <ChevronUp className="h-3 w-3" /> : 
                                  <ChevronDown className="h-3 w-3" />
                                }
                              </Button>
                              {/* Answer */}
                              {isExpanded && (
                                <div className="px-3 pb-3">
                                  <p className="text-gray-700 mb-3 text-sm leading-relaxed">
                                    {faq.answer.replace(/\*\*(.*?)\*\*/g, '$1')}
                                  </p>
                                  <Button
                                    size="sm"
                                    onClick={() => handleActionClick(faq.actionButton)}
                                    className="bg-yellow-600 hover:bg-yellow-700 text-white"
                                  >
                                    {faq.actionButton.text}
                                  </Button>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))}

              {/* Still Need Help Section */}
              <Card className="bg-blue-50 border-blue-200">
                <CardContent className="p-4 text-center">
                  <div className="space-y-2">
                    <Button
                      onClick={() => setActiveView("support")}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white"
                    >👉 Submit a Help Request if you still need help</Button>
                    <Link href="/">
                      <Button variant="outline" className="w-full">
                        👉 Back to Home
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </>
        )}

        {/* Support Request View */}
        {activeView === "support" && (
          <Card>
            <CardContent className="p-6">
              <div className="text-center mb-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">
                  🔍 How can we assist you today?
                </h2>
              </div>

              <div className="space-y-4">
                {/* Category Selection */}
                <div>
                  <Select value={category} onValueChange={setCategory}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select a category" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="technical">Technical Issue</SelectItem>
                      <SelectItem value="billing">Billing Question</SelectItem>
                      <SelectItem value="feature">Feature Request</SelectItem>
                      <SelectItem value="feedback">General Feedback</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Description */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    📝 Describe your issue:
                  </label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Please provide as much detail as possible about your issue or request..."
                    className="min-h-[120px] resize-none"
                  />
                </div>

                {/* Screenshot Upload */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    📷 Upload a screenshot (optional)
                  </label>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      onClick={() => document.getElementById('screenshot-input')?.click()}
                      className="flex-1 flex items-center gap-2"
                    >
                      <Upload className="h-4 w-4" />
                      Choose File
                    </Button>
                    <Button
                      variant="outline"
                      onClick={() => document.getElementById('screenshot-input')?.click()}
                      className="flex-1 flex items-center gap-2"
                    >
                      <Camera className="h-4 w-4" />
                      Take Photo
                    </Button>
                  </div>
                  <input
                    id="screenshot-input"
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                  />
                  {screenshot && (
                    <p className="text-sm text-gray-600 mt-2">
                      Selected: {screenshot.name}
                    </p>
                  )}
                </div>

                {/* Email Field */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    📧 Your email {profile?.email ? "(edit if needed)" : "(required for reply)"}
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={profile?.email ? profile.email : "your.email@example.com"}
                    className="w-full"
                  />
                  {profile?.email && (
                    <p className="text-sm text-gray-500 mt-1">
                      Using email from your profile. You can edit it above if needed.
                    </p>
                  )}
                </div>

                {/* Submit Button */}
                <Button
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="w-full bg-yellow-600 hover:bg-yellow-700 text-white font-semibold py-3"
                >
                  {isSubmitting ? "Submitting..." : "Submit"}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        
      </div>
    </div>
  );
}