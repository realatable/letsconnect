import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Save, Check, Mail, Trash2, Plus, X, Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient } from "@/lib/queryClient";
import { useTrial } from "@/hooks/use-trial";
import type { UserProfile } from "@/types/contact";

interface EmailAccount {
  id: number;
  provider: string;
  email: string;
  isActive: boolean;
  createdAt: string;
}

interface CreditsBalance {
  remainingCredits: number;
  totalCredits: number;
  usedCredits: number;
  freeTrialCredits: number;
  purchasedCredits: number;
  isFreeTrial: boolean;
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
  const { subscription, isPro, isTrialActive } = useTrial();
  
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
    bookMeetingUrl: ''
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
    bookMeetingUrl: ''
  });



  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
  });

  const { data: balance } = useQuery<CreditsBalance>({
    queryKey: ['/api/subscription/balance'],
  });

  const { data: emailAccounts = [] } = useQuery<EmailAccount[]>({
    queryKey: ['/api/email-accounts'],
  });

  useEffect(() => {
    if (profile) {
      setFormData(profile);
      setInitialData(profile);
    }
  }, [profile]);
  
  // Check if form has unsaved changes
  const isDirty = JSON.stringify(formData) !== JSON.stringify(initialData);
  
  // Navigation warning for unsaved changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = 'You have unsaved settings. Click "Save All Settings" first, or your changes will be lost.';
        return 'You have unsaved settings. Click "Save All Settings" first, or your changes will be lost.';
      }
    };
    
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);
  
  // Custom navigation handler for SPA routing  
  const navigate = (path: string) => {
    if (isDirty) {
      const confirmed = window.confirm('You have unsaved settings that will be lost.\n\nClick "Cancel" to stay and save your changes, or "OK" to leave without saving.');
      if (!confirmed) return;
    }
    setLocation(path);
  };
  
  // Handle browser back/forward navigation
  useEffect(() => {
    const handlePopstate = (e: PopStateEvent) => {
      if (isDirty) {
        const confirmed = window.confirm('You have unsaved settings that will be lost.\n\nClick "Cancel" to stay and save your changes, or "OK" to leave without saving.');
        if (!confirmed) {
          // Prevent navigation by pushing the current state back
          window.history.pushState(null, '', window.location.pathname);
          return;
        }
      }
    };
    
    window.addEventListener('popstate', handlePopstate);
    return () => window.removeEventListener('popstate', handlePopstate);
  }, [isDirty]);

  const saveProfileMutation = useMutation({
    mutationFn: async (profileData: UserProfile) => {
      console.log("Saving profile data:", profileData);
      
      // Ensure all string fields are properly formatted
      const cleanedData = Object.fromEntries(
        Object.entries(profileData).map(([key, value]) => [
          key, 
          typeof value === 'string' ? value.trim() : value
        ])
      );
      
      const response = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanedData),
      });
      
      const responseText = await response.text();
      console.log("Profile save response:", response.status, responseText);
      
      if (!response.ok) {
        let errorData;
        try {
          errorData = JSON.parse(responseText);
        } catch {
          errorData = { error: responseText };
        }
        throw new Error(errorData.error || 'Failed to save profile');
      }
      
      return JSON.parse(responseText);
    },
    onSuccess: (data, variables) => {
      // Refresh cache and reset dirty state with saved data to avoid race conditions
      queryClient.invalidateQueries({ queryKey: ['/api/profile'] });
      setInitialData(variables as UserProfile); // Use the actual saved data
      
      // Always show success toast for explicit saves
      toast({ title: "Settings saved successfully!" });
      console.log("✅ Profile saved successfully");
    },
    onError: (error: any) => {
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

  const deleteEmailAccountMutation = useMutation({
    mutationFn: async (accountId: number) => {
      const response = await fetch(`/api/email-accounts/${accountId}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete email account');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/email-accounts'] });
      toast({ title: "Email account disconnected" });
    },
    onError: () => {
      toast({ 
        title: "Failed to disconnect email account", 
        variant: "destructive" 
      });
    }
  });

  const connectGoogleAccount = async () => {
    try {
      const response = await fetch('/api/auth/google');
      const { authUrl } = await response.json();
      
      // Open OAuth popup
      const popup = window.open(authUrl, 'oauth', 'width=600,height=600');
      
      // Listen for messages from popup
      const messageHandler = (event: MessageEvent) => {
        if (event.source === popup) {
          if (event.data.success) {
            toast({ 
              title: "Gmail connected successfully!",
              description: "You can now send emails directly from the app."
            });
            // Refresh email accounts
            queryClient.invalidateQueries({ queryKey: ['/api/email-accounts'] });
          } else {
            toast({ 
              title: "Failed to connect Gmail", 
              description: event.data.error || "Please try again.",
              variant: "destructive" 
            });
          }
          window.removeEventListener('message', messageHandler);
        }
      };
      
      window.addEventListener('message', messageHandler);
      
      // Fallback: Poll for popup close
      const checkClosed = setInterval(() => {
        if (popup?.closed) {
          clearInterval(checkClosed);
          window.removeEventListener('message', messageHandler);
          // Refresh email accounts in case message was missed
          queryClient.invalidateQueries({ queryKey: ['/api/email-accounts'] });
        }
      }, 1000);
      
    } catch (error) {
      toast({ 
        title: "Failed to connect Gmail", 
        variant: "destructive" 
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    console.log("Manual save triggered");
    saveProfileMutation.mutate(formData);
  };

  const handleInputChange = (field: keyof UserProfile, value: string) => {
    const updatedData = { ...formData, [field]: value };
    setFormData(updatedData);
  };



  return (
    <div className="min-h-screen bg-secondary">
      {/* Header */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <Button
            variant="ghost"
            size="sm"
            className="text-primary-foreground hover:bg-primary/80"
            onClick={() => navigate("/contacts")}
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <h1 className="font-oswald text-xl font-bold">Settings</h1>
          <div className="w-8" /> {/* Spacer */}
        </div>
      </header>
      <div className="p-4 space-y-6">
        {/* Profile Settings */}
        <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-6">
            Profile Information
          </h3>
          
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
                placeholder="your.email@company.com"
                disabled={balance?.remainingCredits === 0}
              />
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
            </div>
            
            <div>
              <Label htmlFor="leadMagnetFile">Or Upload Lead Magnet File</Label>
              <Input
                id="leadMagnetFile"
                type="file"
                accept=".pdf,.doc,.docx,.zip,.jpg,.png"
                disabled={balance?.remainingCredits === 0}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    try {
                      const formData = new FormData();
                      formData.append('leadMagnetFile', file);
                      
                      const response = await fetch('/api/profile/upload', {
                        method: 'POST',
                        body: formData,
                      });
                      
                      if (response.ok) {
                        const result = await response.json();
                        handleInputChange('leadMagnetFile', result.filename);
                        toast({ 
                          title: "File uploaded", 
                          description: `${result.originalName} uploaded successfully` 
                        });
                      } else {
                        throw new Error('Upload failed');
                      }
                    } catch (error) {
                      console.error('Upload error:', error);
                      toast({ 
                        title: "Upload failed", 
                        description: "Please try again",
                        variant: "destructive"
                      });
                    }
                  }
                }}
                className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80 disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Upload PDF, Word doc, images, or ZIP files (Max 10MB)
              </p>
              <p className="text-xs text-amber-600 mt-1">Note: File attachments work automatically with connected Gmail accounts. With mailto, you'll need to manually attach the file before sending.</p>
              {formData.leadMagnetFile && (
                <div className="flex items-center justify-between mt-2 p-2 bg-gray-50 rounded">
                  <p className="text-xs text-primary">
                    Selected: {formData.leadMagnetFile}
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      handleInputChange('leadMagnetFile', '');
                      // Reset the file input
                      const fileInput = document.getElementById('leadMagnetFile') as HTMLInputElement;
                      if (fileInput) fileInput.value = '';
                      toast({ 
                        title: "File removed", 
                        description: "Lead magnet file has been removed" 
                      });
                    }}
                    className="text-red-500 hover:text-red-700 p-1 h-auto"
                    disabled={balance?.remainingCredits === 0}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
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
                  {!formData.leadMagnetUrl && formData.leadMagnetFile && (
                    <p>📎 Resource file will be attached to email</p>
                  )}
                </div>
                <p className="font-bold mt-2">In case you needed to hear this today:<br /><span className="italic font-normal">"Your potential is limitless when you align your actions with your deepest values."</span></p>
              </div>
              <p className="text-xs text-amber-600 mt-2">Note: The message and quotes are not customizable with Gmail integration. Use the mailto to customize emails manually.</p>
            </div>
          </div>
        </div>



        {/* Account Info */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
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
            onClick={() => navigate("/billing")}
          >
            Purchase Credit Packs
          </Button>
        </div>



        {/* Email Integration Section */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-gray-900 mb-4">
            Email Integration
          </h3>
          <p className="text-sm text-gray-600 mb-6">
            Connect your email account to send personalized emails directly from the app
          </p>

          {/* Connected Accounts */}
          {emailAccounts.length > 0 && (
            <div className="space-y-2 mb-4">
              <Label>Connected Accounts</Label>
              {emailAccounts.map((account) => (
                <div key={account.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div className="flex items-center space-x-3">
                    <Mail className="h-4 w-4" />
                    <div>
                      <p className="font-medium">{account.email}</p>
                      <p className="text-sm text-muted-foreground">
                        Gmail{account.isActive && ' (Active)'}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => deleteEmailAccountMutation.mutate(account.id)}
                    disabled={deleteEmailAccountMutation.isPending || balance?.remainingCredits === 0}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {/* Connect New Account */}
          <div className="space-y-3">
            <Label>Connect Email Account</Label>
            <div className="flex space-x-3">
              <Button
                variant="outline"
                onClick={connectGoogleAccount}
                className="flex items-center space-x-2"
                disabled={balance?.remainingCredits === 0}
              >
                {balance?.remainingCredits === 0 ? <Lock className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                <span>Connect Gmail</span>
              </Button>
            </div>
            {emailAccounts.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Connect your Gmail account to send emails directly. 
                If no account is connected, the app will open your default email client.
              </p>
            )}
          </div>
        </div>

        {/* Save All Settings Button */}
        <div className="sticky bottom-4">
          <Button
            onClick={handleSubmit}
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
    </div>
  );
}
