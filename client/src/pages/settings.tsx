import { useState, useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ArrowLeft, Save, Check, X, Lock, Download } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTrial } from "@/hooks/use-trial";
import { useAuth } from "@/hooks/useAuth";
import ProfileAvatar from "@/components/profile-avatar";
import type { UserProfile } from "@/types/contact";
import { setupInstallPromptHooks, triggerInstall, isInstalled, getPlatformInstructions } from "@/lib/install";


interface CreditsBalance {
  remainingCredits: number;
  totalCredits: number;
  usedCredits: number;
  freeTrialCredits: number;
  purchasedCredits: number;
  isFreeTrial: boolean;
}

interface SubscriptionStatus {
  planType: string;
  subscriptionStatus: string | null;
  isProConnect: boolean;
  creditBalance: number;
  currentPeriodEnd: string | null;
  monthlyScanCount: number;
  hasPaymentMethod: boolean;
}

// Using QR Scanner + Tesseract.js OCR system

function OCRStatusDisplay() {

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between p-3 border rounded-lg">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
            <span className="font-medium">Tesseract.js</span>
          </div>
          <span className="text-sm text-muted-foreground">Local OCR Processing</span>
        </div>
        <div className="flex items-center space-x-1">
          <Check className="h-4 w-4 text-green-500" />
          <span className="text-sm text-green-600">Active</span>
        </div>
      </div>

      <div className="flex items-center justify-between p-3 border rounded-lg">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2">
            <div className="w-2 h-2 bg-green-500 rounded-full"></div>
            <span className="font-medium">QR Code Scanner</span>
          </div>
          <span className="text-sm text-muted-foreground">Instant Contact Detection</span>
        </div>
        <div className="flex items-center space-x-1">
          <Check className="h-4 w-4 text-green-500" />
          <span className="text-sm text-green-600">Active</span>
        </div>
      </div>

      <div className="text-xs text-muted-foreground bg-gray-50 p-3 rounded-lg">
        <p className="font-medium mb-1">How it works:</p>
        <p>• QR Code Detection: Camera automatically detects QR codes for instant contact import</p>
        <p>• Text OCR: Tesseract.js processes traditional business card text locally</p>
        <p>• Smart Switching: System automatically chooses best method for each card</p>
      </div>
    </div>
  );
}

export default function Settings() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const { user } = useAuth();
  const { subscription, isPro, isTrialActive } = useTrial();
  const [showInstallButton, setShowInstallButton] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [platformInstructions, setPlatformInstructions] = useState({ platform: '', steps: [] as string[] });
  
  const [formData, setFormData] = useState<UserProfile>({
    fullName: '',
    email: '',
    title: '',
    company: '',
    phone: '',
    website: '',
    linkedin: '',
    leadMagnetUrl: '',
    leadMagnetFile: '',
    bookMeetingUrl: '',
    profileImage: ''
  });
  
  const [initialData, setInitialData] = useState<UserProfile>({
    fullName: '',
    email: '',
    title: '',
    company: '',
    phone: '',
    website: '',
    linkedin: '',
    leadMagnetUrl: '',
    leadMagnetFile: '',
    bookMeetingUrl: '',
    profileImage: ''
  });
  
  // Guards to prevent form reset during save operations
  const hasHydratedRef = useRef(false);
  const isSavingRef = useRef(false);
  const hasAutoPopulatedEmailRef = useRef(false);



  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
    refetchOnWindowFocus: false, // Prevent refetch during editing
    staleTime: 5 * 60 * 1000, // 5 minutes
  });

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
  });

  const { data: subscriptionStatus } = useQuery<SubscriptionStatus>({
    queryKey: ['/api/subscription/status'],
  });


  // Helper function to normalize data for comparison
  const normalizeData = (data: UserProfile): UserProfile => {
    const normalized = { ...data };
    Object.keys(normalized).forEach(key => {
      const value = normalized[key as keyof UserProfile];
      if (typeof value === 'string') {
        (normalized as any)[key] = value.trim();
      } else if (value === undefined || value === null) {
        // Coerce falsy values to empty string for stable comparison
        (normalized as any)[key] = '';
      }
    });
    return normalized;
  };

  // Check if form has unsaved changes using normalized data
  const isDirty = JSON.stringify(normalizeData(formData)) !== JSON.stringify(normalizeData(initialData));

  // Setup install prompt hooks
  useEffect(() => {
    if (!isInstalled()) {
      setupInstallPromptHooks(() => {
        setShowInstallButton(true);
      });
    }
  }, []);

  const handleInstallClick = async () => {
    const result = await triggerInstall();
    if (result === 'manual') {
      const instructions = getPlatformInstructions();
      setPlatformInstructions(instructions);
      setShowInstallModal(true);
    } else if (result === 'accepted') {
      toast({
        title: "App installed successfully!",
        description: "You can now use Let's Connect as a standalone app"
      });
    }
  };

  // Main hydration effect - loads profile data into form
  useEffect(() => {
    if (!profile) return;
    if (isSavingRef.current) return; // Don't hydrate during save operations
    if (hasHydratedRef.current && isDirty) return; // Don't overwrite user edits
    
    // If we've auto-populated the email, don't let empty server data overwrite it
    if (hasHydratedRef.current && hasAutoPopulatedEmailRef.current && !profile.email?.trim()) {
      return;
    }
    
    const normalizedProfile = normalizeData(profile);
    setFormData(normalizedProfile);
    setInitialData(normalizedProfile);
    hasHydratedRef.current = true;
  }, [profile, isDirty]);

  // Separate effect for email auto-population to handle auth timing
  useEffect(() => {
    // Only auto-populate if:
    // 1. We have both profile and auth user data
    // 2. Profile email is empty
    // 3. We have verified auth email
    // 4. We haven't already auto-populated
    // 5. User hasn't made edits yet
    if (!profile || !user) return;
    if (hasAutoPopulatedEmailRef.current) return;
    if (isSavingRef.current) return;
    
    const authEmail = (user as any)?.email;
    const emailVerified = (user as any)?.emailVerified;
    const profileEmail = profile.email?.trim();
    
    // Auto-fill only if email is verified
    if (!profileEmail && authEmail && emailVerified && !isDirty) {
      setFormData(prev => ({ ...prev, email: authEmail }));
      setInitialData(prev => ({ ...prev, email: authEmail }));
      hasAutoPopulatedEmailRef.current = true;
    }
  }, [profile, user, isDirty]);
  
  

  const saveProfileMutation = useMutation({
    mutationFn: async (profileData: UserProfile) => {
      isSavingRef.current = true;
      console.log("Saving profile data:", profileData);
      
      // Ensure all string fields are properly formatted
      const cleanedData = Object.fromEntries(
        Object.entries(profileData).map(([key, value]) => [
          key, 
          typeof value === 'string' ? value.trim() : value
        ])
      );
      
      const response = await apiRequest('PUT', '/api/profile', cleanedData);
      return response.json();
    },
    onSuccess: (data, variables) => {
      const normalizedData = normalizeData(data as UserProfile);
      
      // Update local state manually to prevent race conditions
      queryClient.setQueryData(['/api/profile'], normalizedData);
      setFormData(normalizedData);
      setInitialData(normalizedData);
      
      isSavingRef.current = false;
      
      // Always show success toast for explicit saves
      toast({ title: "Settings saved successfully!" });
      console.log("✅ Profile saved successfully");
    },
    onError: (error: any) => {
      isSavingRef.current = false;
      console.error("Profile save error:", error);
      
      let errorMessage = "Please check your input and try again";
      
      try {
        if (error.response?.data?.details) {
          if (Array.isArray(error.response.data.details)) {
            errorMessage = `Validation error: ${error.response.data.details.map((d: any) => d.message || d.field).join(', ')}`;
          } else {
            errorMessage = error.response.data.details;
          }
        } else if (error.response?.data?.error) {
          errorMessage = error.response.data.error;
        } else if (error.message) {
          errorMessage = error.message;
        }
      } catch (parseError) {
        console.warn("Error parsing error response:", parseError);
      }
      
      toast({ 
        title: "Failed to save settings", 
        description: errorMessage,
        variant: "destructive" 
      });
    }
  });



  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfileMutation.mutate(formData);
  };

  const handleInputChange = (field: keyof UserProfile, value: string) => {
    const updatedData = { ...formData, [field]: value };
    setFormData(updatedData);
  };



  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <header className={`${isDirty ? 'bg-orange-500' : 'bg-primary'} text-primary-foreground shadow-lg transition-colors duration-200`}>
        <div className="flex items-center justify-between p-4">
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-primary/80"
            onClick={() => setLocation("/contacts")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center space-x-2">
            <h1 className="font-oswald text-xl font-bold">Settings</h1>
            {isDirty && (
              <div className="flex items-center space-x-1">
                <div className="w-2 h-2 bg-white rounded-full animate-pulse"></div>
                <span className="text-sm font-medium">Unsaved</span>
              </div>
            )}
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="bg-background text-foreground hover:bg-background/80 font-oswald"
            onClick={async () => {
              try {
                await apiRequest('POST', '/api/auth/signout');
                queryClient.clear();
                window.location.href = '/';
              } catch (error) {
                toast({
                  title: "Sign out failed",
                  description: "Please try again",
                  variant: "destructive"
                });
              }
            }}
            data-testid="button-signout"
          >
            Sign Out
          </Button>
        </div>
        {isDirty && (
          <div className="bg-orange-600 text-center py-2 px-4">
            <p className="text-sm font-medium">You have unsaved changes • Click "Save All Settings" to save</p>
          </div>
        )}
      </header>
      <div className="p-4 space-y-6">
        {/* Profile Settings */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-6">
            Profile Information
          </h3>
          
          {/* Profile Picture */}
          <div className="flex justify-center mb-6" data-testid="profile-avatar-section">
            <ProfileAvatar 
              name={profile?.fullName}
              profileImage={formData?.profileImage || profile?.profileImage}
              size="xl"
              editable={balance?.remainingCredits !== 0}
              uploadEndpoint="/api/profile/image"
              onImageUpdate={(filename) => {
                // The /api/profile/image endpoint already saved to database
                // Just update the cache and local state to reflect the change
                const currentProfile = queryClient.getQueryData<UserProfile>(['/api/profile']);
                const updatedProfile = {
                  ...(currentProfile || {}),
                  profileImage: filename
                } as UserProfile;
                
                // Update cache
                queryClient.setQueryData<UserProfile>(['/api/profile'], updatedProfile);
                
                // Update form data to include the new image
                setFormData(prev => ({ ...prev, profileImage: filename }));
                setInitialData(prev => ({ ...prev, profileImage: filename }));
              }}
              className="bg-primary/10 border-2 border-primary/30"
            />
          </div>
          
          {balance?.remainingCredits === 0 && (
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4 mb-6">
              <div className="flex items-center">
                <Lock className="h-5 w-5 text-orange-600 mr-2" />
                <div>
                  <p className="text-orange-800 font-medium">Settings Locked</p>
                  <p className="text-orange-700 text-sm">Purchase credit packs to modify your profile settings</p>
                </div>
              </div>
            </div>
          )}
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                value={formData.fullName || ''}
                onChange={(e) => handleInputChange('fullName', e.target.value)}
                placeholder="Enter your full name"
                disabled={balance?.remainingCredits === 0}
              />
            </div>
            
            <div>
              <Label htmlFor="email">Email Address</Label>
              <Input
                id="email"
                type="email"
                value={formData.email || ''}
                onChange={(e) => handleInputChange('email', e.target.value)}
                disabled={balance?.remainingCredits === 0}
                data-testid="input-email"
              />
              {/* Suggestion chip for sign-in email */}
              {!formData.email && (user as any)?.email && (
                <button
                  type="button"
                  onClick={() => {
                    const authEmail = (user as any)?.email;
                    if (authEmail) {
                      setFormData(prev => ({ ...prev, email: authEmail }));
                      setInitialData(prev => ({ ...prev, email: authEmail }));
                      hasAutoPopulatedEmailRef.current = true;
                    }
                  }}
                  className="mt-2 text-sm text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-1"
                  data-testid="button-use-signin-email"
                >
                  Use your sign-in email ({(user as any)?.email})
                </button>
              )}
            </div>
            
            <div>
              <Label htmlFor="title">Job Title</Label>
              <Input
                id="title"
                value={formData.title || ''}
                onChange={(e) => handleInputChange('title', e.target.value)}
                placeholder="Your job title"
                disabled={balance?.remainingCredits === 0}
              />
            </div>
            
            <div>
              <Label htmlFor="company">Company</Label>
              <Input
                id="company"
                value={formData.company || ''}
                onChange={(e) => handleInputChange('company', e.target.value)}
                placeholder="Your company name"
                disabled={balance?.remainingCredits === 0}
              />
            </div>

            <div>
              <Label htmlFor="phone">Phone Number</Label>
              <Input
                id="phone"
                type="tel"
                value={formData.phone || ''}
                onChange={(e) => handleInputChange('phone', e.target.value)}
                placeholder="+1 (555) 123-4567"
                disabled={balance?.remainingCredits === 0}
              />
            </div>
            
            <div>
              <Label htmlFor="website">Website URL</Label>
              <Input
                id="website"
                type="url"
                value={formData.website || ''}
                onChange={(e) => handleInputChange('website', e.target.value)}
                placeholder="https://yourwebsite.com"
                disabled={balance?.remainingCredits === 0}
              />
            </div>
            
            <div>
              <Label htmlFor="linkedin">LinkedIn URL</Label>
              <Input
                id="linkedin"
                type="url"
                value={formData.linkedin || ''}
                onChange={(e) => handleInputChange('linkedin', e.target.value)}
                placeholder="https://linkedin.com/in/yourprofile"
                disabled={balance?.remainingCredits === 0}
              />
            </div>
            
            <div>
              <Label htmlFor="bookMeetingUrl">Book a Meeting URL</Label>
              <Input
                id="bookMeetingUrl"
                type="url"
                value={formData.bookMeetingUrl || ''}
                onChange={(e) => handleInputChange('bookMeetingUrl', e.target.value)}
                placeholder="https://calendly.com/yourname or https://cal.com/yourname"
                disabled={balance?.remainingCredits === 0}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Link to your calendar booking page (Calendly, Cal.com, etc.)
              </p>
            </div>
          </div>

        </form>

        {/* Email Settings */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-6">
            Email Templates
          </h3>
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="leadMagnetUrl">Lead Magnet URL</Label>
              <Input
                id="leadMagnetUrl"
                type="url"
                value={formData.leadMagnetUrl || ''}
                onChange={(e) => handleInputChange('leadMagnetUrl', e.target.value)}
                placeholder="https://yoursite.com/free-resource"
                disabled={balance?.remainingCredits === 0}
              />
              <p className="text-xs text-muted-foreground mt-1">
                Link to your free resource for email signatures
              </p>
              <p className="text-xs text-amber-600 mt-1">
                Note: You can attach files when composing the email in your mailto client.
              </p>
            </div>
            
            <div>
              <Label>Email Template Preview</Label>
              <div className="bg-gray-50 p-4 rounded-lg text-sm space-y-2">
                <p className="font-medium">Subject: Great meeting you at {"{{location}}"}!</p>
                <p>Hi {"{{firstName}}"},</p>
                <p>Great meeting you at {"{{location}}"}! I'd love to stay in touch and explore ways we can continue learning and supporting each other.</p>
                <p>I have attached additional information about the work I do that I felt would be helpful to you.</p>
                <p>Looking forward to staying in touch!</p>
                <p>Warm regards,</p>
                <div className="space-y-1">
                  {/* First line: Name | LinkedIn */}
                  <p>
                    {formData.fullName || "{{yourFullName}}"}
                    {formData.linkedin && (
                      <span> | <a href={formData.linkedin} className="text-primary underline">LinkedIn</a></span>
                    )}
                  </p>
                  
                  {/* Second line: Company | Job Title */}
                  {(formData.company || formData.title) && (
                    <p>
                      {[formData.company, formData.title].filter(Boolean).join(' | ')}
                    </p>
                  )}
                  
                  {/* Third line: Website */}
                  {formData.website && <p>{formData.website}</p>}
                  
                  {/* Fourth line: Resource */}
                  {formData.leadMagnetUrl && (
                    <p><a href={formData.leadMagnetUrl} className="text-primary underline">Resource</a></p>
                  )}
                </div>
                <p className="font-bold mt-2">In case you needed to hear this today:<br /><span className="italic font-normal">"Your potential is limitless when you align your actions with your deepest values."</span></p>
              </div>
              <p className="text-xs text-muted-foreground mt-2">Note: Using mailto links, you can customize the email message before sending.</p>
            </div>
          </div>
        </div>



        {/* Account Info */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          {subscriptionStatus?.isProConnect ? (
            <>
              <h3 className="font-oswald text-xl font-semibold text-gray-900 mb-4">
                Your Pro Connect Plan
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-900">Plan Status</span>
                  <span className={`text-lg font-semibold ${
                    subscriptionStatus.subscriptionStatus === 'active' ? 'text-green-600' :
                    subscriptionStatus.subscriptionStatus === 'past_due' ? 'text-amber-600' :
                    subscriptionStatus.subscriptionStatus === 'canceled' ? 'text-red-600' :
                    'text-gray-600'
                  }`}>
                    {subscriptionStatus.subscriptionStatus === 'active' ? 'Active' :
                     subscriptionStatus.subscriptionStatus === 'past_due' ? 'Past Due' :
                     subscriptionStatus.subscriptionStatus === 'canceled' ? 'Canceled' :
                     subscriptionStatus.subscriptionStatus || 'Unknown'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-900">Monthly scans used</span>
                  <span className="text-gray-600">{subscriptionStatus.monthlyScanCount || 0}</span>
                </div>
                {subscriptionStatus.currentPeriodEnd && (
                  <div className="flex items-center justify-between">
                    <span className="text-gray-900">Next billing date</span>
                    <span className="text-gray-600">
                      {new Date(subscriptionStatus.currentPeriodEnd).toLocaleDateString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric'
                      })}
                    </span>
                  </div>
                )}
              </div>

              <Button 
                className="w-full mt-4 bg-primary hover:bg-primary/80"
                onClick={() => setLocation("/billing")}
              >
                Manage Subscription
              </Button>
            </>
          ) : (
            <>
              <h3 className="font-oswald text-xl font-semibold text-gray-900 mb-4">
                Account & Credits
              </h3>
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-gray-900">Credits remaining</span>
                  <span className="text-2xl font-bold text-primary">
                    {balance?.remainingCredits ?? '--'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-gray-900">Free trial scans</span>
                  <span className="text-gray-600">10 included</span>
                </div>
              </div>

              <Button 
                className="w-full mt-4 bg-primary hover:bg-primary/80"
                onClick={() => setLocation("/billing")}
              >
                Purchase Credit Packs
              </Button>
            </>
          )}
        </div>

        {/* Install App */}
        {!isInstalled() && (
          <div className="bg-white rounded-2xl p-6 shadow-md">
            <h3 className="font-oswald text-xl font-semibold text-gray-900 mb-4">
              Install App
            </h3>
            <p className="text-sm text-gray-600 mb-4">
              Install Let's Connect on your device for quick access and a better experience
            </p>
            <Button 
              className="w-full bg-primary hover:bg-primary/80"
              onClick={handleInstallClick}
              data-testid="button-install-app"
            >
              <Download className="mr-2 h-4 w-4" />
              Install Let's Connect
            </Button>
          </div>
        )}





        {/* Save All Settings Button */}
        <div className="sticky bottom-4">
          <Button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleSubmit(e);
            }}
            className="w-full bg-primary hover:bg-primary/80"
            disabled={!isDirty || saveProfileMutation.isPending || balance?.remainingCredits === 0}
          >
            {saveProfileMutation.isPending ? (
              <>Saving...</>
            ) : balance?.remainingCredits === 0 ? (
              <>
                <Lock className="mr-2 h-4 w-4" />
                Purchase Credits to Save Settings
              </>
            ) : !isDirty ? (
              <>
                <Check className="mr-2 h-4 w-4" />
                No Changes to Save
              </>
            ) : (
              <>
                <Save className="mr-2 h-4 w-4" />
                Save All Settings
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Install Instructions Modal */}
      <Dialog open={showInstallModal} onOpenChange={setShowInstallModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Install Let's Connect</DialogTitle>
            <DialogDescription>
              Follow these steps to install the app on your {platformInstructions.platform} device
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <ol className="space-y-3">
              {platformInstructions.steps.map((step, index) => (
                <li key={index} className="flex items-start space-x-3">
                  <span className="flex-shrink-0 w-6 h-6 bg-primary text-white rounded-full flex items-center justify-center text-sm font-bold">
                    {index + 1}
                  </span>
                  <span className="text-sm text-gray-700 pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            <Button 
              className="w-full" 
              onClick={() => setShowInstallModal(false)}
            >
              Got it
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
