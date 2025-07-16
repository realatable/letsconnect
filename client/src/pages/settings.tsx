import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Save, Check, Mail, Trash2, Plus, X } from "lucide-react";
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

interface VisionStatus {
  available: boolean;
  connected: boolean;
  provider: string;
}

function VisionStatusDisplay() {
  const { data: visionStatus, isLoading } = useQuery<VisionStatus>({
    queryKey: ['/api/vision/status'],
  });

  if (isLoading) {
    return (
      <div className="flex items-center space-x-2">
        <div className="animate-spin w-4 h-4 border-2 border-primary border-t-transparent rounded-full"></div>
        <span className="text-sm text-muted-foreground">Checking Vision API status...</span>
      </div>
    );
  }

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
            <div className={`w-2 h-2 rounded-full ${visionStatus?.connected ? 'bg-green-500' : 'bg-gray-400'}`}></div>
            <span className="font-medium">Google Cloud Vision</span>
          </div>
          <span className="text-sm text-muted-foreground">AI-powered OCR Fallback</span>
        </div>
        <div className="flex items-center space-x-1">
          {visionStatus?.connected ? (
            <>
              <Check className="h-4 w-4 text-green-500" />
              <span className="text-sm text-green-600">Connected</span>
            </>
          ) : visionStatus?.available ? (
            <>
              <X className="h-4 w-4 text-orange-500" />
              <span className="text-sm text-orange-600">Available (Needs Setup)</span>
            </>
          ) : (
            <>
              <X className="h-4 w-4 text-gray-500" />
              <span className="text-sm text-gray-600">Not Configured</span>
            </>
          )}
        </div>
      </div>

      <div className="text-xs text-muted-foreground bg-gray-50 p-3 rounded-lg">
        <p className="font-medium mb-1">How it works:</p>
        <p>• Primary: Tesseract.js processes images locally in your browser</p>
        <p>• Fallback: When confidence is below 85%, Google Vision API is used for better accuracy</p>
        {!visionStatus?.connected && (
          <p className="mt-2 text-orange-600">• To enable Vision API, add Google Cloud credentials to environment variables</p>
        )}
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

  const [appSettings, setAppSettings] = useState({
    autoSave: true,
    highQualityOCR: true
  });

  const { data: profile } = useQuery<UserProfile>({
    queryKey: ['/api/profile'],
  });

  const { data: emailAccounts = [] } = useQuery<EmailAccount[]>({
    queryKey: ['/api/email-accounts'],
  });

  useEffect(() => {
    if (profile) {
      setFormData(profile);
    }
  }, [profile]);

  const saveProfileMutation = useMutation({
    mutationFn: async (profileData: UserProfile) => {
      const response = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profileData),
      });
      if (!response.ok) throw new Error('Failed to save profile');
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/profile'] });
      toast({ title: "Settings saved successfully!" });
    },
    onError: () => {
      toast({ 
        title: "Failed to save settings", 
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

  const connectEmailAccount = async (provider: 'google' | 'microsoft') => {
    try {
      const response = await fetch(`/api/auth/${provider}`);
      const { authUrl } = await response.json();
      
      // Open OAuth popup
      const popup = window.open(authUrl, 'oauth', 'width=600,height=600');
      
      // Listen for messages from popup
      const messageHandler = (event: MessageEvent) => {
        if (event.source === popup) {
          if (event.data.success) {
            toast({ 
              title: `${provider === 'google' ? 'Gmail' : 'Outlook'} connected successfully!`,
              description: "You can now send emails directly from the app."
            });
            // Refresh email accounts
            queryClient.invalidateQueries({ queryKey: ['/api/email-accounts'] });
          } else {
            toast({ 
              title: `Failed to connect ${provider === 'google' ? 'Gmail' : 'Outlook'}`, 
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
        title: `Failed to connect ${provider === 'google' ? 'Gmail' : 'Outlook'}`, 
        variant: "destructive" 
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    saveProfileMutation.mutate(formData);
  };

  const handleInputChange = (field: keyof UserProfile, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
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
            onClick={() => setLocation("/contacts")}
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
          
          <div className="space-y-4">
            <div>
              <Label htmlFor="fullName">Full Name</Label>
              <Input
                id="fullName"
                value={formData.fullName || ''}
                onChange={(e) => handleInputChange('fullName', e.target.value)}
                placeholder="Enter your full name"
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
              />
            </div>
            
            <div>
              <Label htmlFor="title">Job Title</Label>
              <Input
                id="title"
                value={formData.title || ''}
                onChange={(e) => handleInputChange('title', e.target.value)}
                placeholder="Your job title"
              />
            </div>
            
            <div>
              <Label htmlFor="company">Company</Label>
              <Input
                id="company"
                value={formData.company || ''}
                onChange={(e) => handleInputChange('company', e.target.value)}
                placeholder="Your company name"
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
                className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary file:text-primary-foreground hover:file:bg-primary/80"
              />
              <p className="text-xs text-muted-foreground mt-1">
                Upload PDF, Word doc, images, or ZIP files (Max 10MB)
              </p>
              <p className="text-xs text-amber-600 mt-1">
                Note: File attachments work automatically with connected Gmail/Outlook accounts. With mailto, you'll need to manually attach the file before sending.
              </p>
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
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>
            
            <div>
              <Label>Email Template Preview</Label>
              <div className="bg-gray-50 p-4 rounded-lg text-sm space-y-2">
                <p className="font-medium">Subject: Great connecting with you!</p>
                <p>Hi {"{{firstName}}"},</p>
                <p>It was a pleasure connecting with you. I'd love to stay in touch and explore ways we might collaborate.</p>
                <p className="italic">Inspirational Quote:</p>
                <p className="italic text-accent-foreground">{"{{aiQuote}}"}</p>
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
              </div>
            </div>
          </div>
        </div>

        {/* App Settings */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-6">
            App Settings
          </h3>
          
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-secondary-foreground">Auto-save scanned contacts</p>
                <p className="text-sm text-muted-foreground">
                  Automatically save contacts after scanning
                </p>
              </div>
              <Switch
                checked={appSettings.autoSave}
                onCheckedChange={(checked) => 
                  setAppSettings(prev => ({ ...prev, autoSave: checked }))
                }
              />
            </div>
            
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-secondary-foreground">High-quality OCR</p>
                <p className="text-sm text-muted-foreground">
                  Use advanced OCR for better accuracy
                </p>
              </div>
              <Switch
                checked={appSettings.highQualityOCR}
                onCheckedChange={(checked) => 
                  setAppSettings(prev => ({ ...prev, highQualityOCR: checked }))
                }
              />
            </div>
          </div>
        </div>

        {/* Account Info */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-4">
            Account
          </h3>
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-secondary-foreground">Plan</span>
              <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                isPro 
                  ? 'bg-accent text-accent-foreground'
                  : isTrialActive
                  ? 'bg-primary/10 text-primary'
                  : 'bg-gray-100 text-gray-600'
              }`}>
                {isPro ? 'Pro' : isTrialActive ? 'Trial' : 'Free'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-secondary-foreground">Scans remaining</span>
              <span className="text-muted-foreground">
                {isPro || isTrialActive ? 'Unlimited' : `${Math.max(0, 5 - (subscription?.scanCount || 0))}`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-secondary-foreground">Exports remaining</span>
              <span className="text-muted-foreground">
                {isPro || isTrialActive ? 'Unlimited' : `${Math.max(0, 1 - (subscription?.exportCount || 0))}`}
              </span>
            </div>
            {isTrialActive && subscription?.trialEndDate && (
              <div className="flex items-center justify-between">
                <span className="text-secondary-foreground">Trial ends</span>
                <span className="text-muted-foreground">
                  {new Date(subscription.trialEndDate).toLocaleDateString()}
                </span>
              </div>
            )}
          </div>

          {!isPro && (
            <Button className="w-full mt-4 bg-accent hover:bg-accent/80 text-accent-foreground">
              Upgrade to Pro - $12.99
            </Button>
          )}
        </div>

        {/* OCR & Vision API Status */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-4">
            OCR & AI Vision
          </h3>
          <p className="text-sm text-muted-foreground mb-6">
            Enhanced OCR processing with Google Cloud Vision AI fallback for better accuracy
          </p>
          
          <VisionStatusDisplay />
        </div>

        {/* Email Integration Section */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-secondary-foreground mb-4">
            Email Integration
          </h3>
          <p className="text-sm text-muted-foreground mb-6">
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
                        {account.provider === 'gmail' ? 'Gmail' : 'Outlook'} 
                        {account.isActive && ' (Active)'}
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => deleteEmailAccountMutation.mutate(account.id)}
                    disabled={deleteEmailAccountMutation.isPending}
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
                onClick={() => connectEmailAccount('google')}
                className="flex items-center space-x-2"
              >
                <Plus className="h-4 w-4" />
                <span>Connect Gmail</span>
              </Button>
              <Button
                variant="outline"
                onClick={() => connectEmailAccount('microsoft')}
                className="flex items-center space-x-2"
              >
                <Plus className="h-4 w-4" />
                <span>Connect Outlook</span>
              </Button>
            </div>
            {emailAccounts.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Connect your Gmail or Outlook account to send emails directly. 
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
            disabled={saveProfileMutation.isPending}
          >
            {saveProfileMutation.isPending ? (
              <>Saving...</>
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
