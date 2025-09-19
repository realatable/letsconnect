import { useState, useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, Save, Check, X, Lock } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTrial } from "@/hooks/use-trial";
import type { UserProfile } from "@/types/contact";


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


  useEffect(() => {
    if (profile) {
      setFormData(profile);
      setInitialData(profile);
    }
  }, [profile]);
  
  // Check if form has unsaved changes
  const isDirty = JSON.stringify(formData) !== JSON.stringify(initialData);
  
  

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
      
      const response = await apiRequest('PUT', '/api/profile', cleanedData);
      return response.json();
    },
    onSuccess: (data, variables) => {
      // Refresh cache and reset dirty state with saved data to avoid race conditions
      queryClient.invalidateQueries({ queryKey: ['/api/profile'] });
      setInitialData(data as UserProfile); // Use server response to ensure server-normalized data
      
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
          <div className="w-8" /> {/* Spacer */}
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
                        credentials: 'include', // CRITICAL: Include session cookie for authentication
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
              <p className="text-xs text-amber-600 mt-1">Note: With mailto links, you'll need to manually attach the file before sending.</p>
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
                    <X className="h-4 w-4" />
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
              <p className="text-xs text-muted-foreground mt-2">Note: Using mailto links, you can customize the email message before sending.</p>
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
            onClick={() => setLocation("/billing")}
          >
            Purchase Credit Packs
          </Button>
        </div>




        {/* DEBUG: Test POST Request */}
        <div className="bg-white rounded-2xl p-6 shadow-md">
          <h3 className="font-oswald text-xl font-semibold text-gray-900 mb-4">
            Debug Tools
          </h3>
          <Button
            type="button"
            data-testid="button-comprehensive-debug"
            variant="outline"
            className="w-full"
            onClick={async () => {
              console.log('🚨 COMPREHENSIVE POST REQUEST DEBUG STARTING...');
              
              const results: any = {};
              
              try {
                // 1. Environment Check
                console.log('📋 STEP 1: Environment Check');
                results.environment = {
                  online: navigator.onLine,
                  url: window.location.href,
                  userAgent: navigator.userAgent,
                  serviceWorker: 'serviceWorker' in navigator,
                  swController: navigator.serviceWorker?.controller?.scriptURL
                };
                console.log('Environment:', results.environment);
                
                // 2. Service Worker Status  
                console.log('📋 STEP 2: Service Worker Analysis');
                if ('serviceWorker' in navigator) {
                  const registration = await navigator.serviceWorker.getRegistration();
                  results.serviceWorker = {
                    hasRegistration: !!registration,
                    state: registration?.active?.state,
                    scriptURL: registration?.active?.scriptURL,
                    scope: registration?.scope,
                    updateViaCache: registration?.updateViaCache
                  };
                  console.log('SW Status:', results.serviceWorker);
                  
                  // Check for pending service worker
                  if (registration?.waiting) {
                    console.warn('⚠️ Service worker waiting to activate!');
                    results.serviceWorker.waitingWorker = true;
                  }
                  
                  // Verify SW version for POST fix
                  if (registration?.active?.scriptURL) {
                    const swUrl = registration.active.scriptURL;
                    results.serviceWorker.hasPostFix = swUrl.includes('2.1.5') || swUrl.includes('post-fix');
                    if (!results.serviceWorker.hasPostFix) {
                      console.warn('⚠️ Service worker may not have POST fix!');
                    }
                  }
                } else {
                  results.serviceWorker = { available: false };
                }
                
                // 3. Test GET request baseline
                console.log('📋 STEP 3: GET Request Baseline');
                const getStart = performance.now();
                const getResponse = await fetch('/api/subscription/balance', { 
                  credentials: 'include',
                  cache: 'no-cache'
                });
                const getTime = performance.now() - getStart;
                results.getTest = {
                  ok: getResponse.ok,
                  status: getResponse.status,
                  headers: Object.fromEntries(getResponse.headers.entries()),
                  timing: Math.round(getTime)
                };
                console.log('GET Test:', results.getTest);
                
                // 4. Test POST with raw fetch (bypassing utilities)
                console.log('📋 STEP 4: Raw POST Test');
                const postStart = performance.now();
                try {
                  const rawPostResponse = await fetch('/api/debug/test-post', {
                    method: 'POST',
                    headers: { 
                      'Content-Type': 'application/json',
                      'X-Debug-Source': 'raw-fetch-test'
                    },
                    body: JSON.stringify({ 
                      test: 'raw-post-debug',
                      timestamp: Date.now(),
                      sessionTest: true
                    }),
                    credentials: 'include',
                    cache: 'no-cache'
                  });
                  const postTime = performance.now() - postStart;
                  
                  let responseData: any = null;
                  let parseError: string | null = null;
                  
                  try {
                    const responseText = await rawPostResponse.text();
                    responseData = JSON.parse(responseText);
                  } catch (parseErr: any) {
                    parseError = `Parse error: ${parseErr.message}`;
                  }
                  
                  results.rawPost = {
                    ok: rawPostResponse.ok,
                    status: rawPostResponse.status,
                    statusText: rawPostResponse.statusText,
                    headers: Object.fromEntries(rawPostResponse.headers.entries()),
                    timing: Math.round(postTime),
                    reached: responseData?.reached === true, // CRITICAL: Proves server was reached
                    responseData,
                    parseError
                  };
                  
                  if (results.rawPost.reached) {
                    console.log('✅ Raw POST REACHED SERVER:', results.rawPost);
                  } else {
                    console.warn('⚠️ Raw POST did not reach server:', results.rawPost);
                  }
                } catch (postError: any) {
                  results.rawPost = {
                    error: postError.message,
                    name: postError.name,
                    stack: postError.stack,
                    reached: false
                  };
                  console.error('❌ Raw POST Network Error:', results.rawPost);
                }
                
                // 5. Test apiRequest utility
                console.log('📋 STEP 5: apiRequest Utility Test');
                try {
                  const apiStart = performance.now();
                  const apiResponse = await apiRequest('POST', '/api/debug/test-post', {
                    test: 'api-request-debug',
                    timestamp: Date.now(),
                    source: 'apiRequest-utility'
                  });
                  const apiTime = performance.now() - apiStart;
                  
                  const apiResult = await apiResponse.json();
                  results.apiRequest = {
                    ok: apiResponse.ok,
                    status: apiResponse.status,
                    timing: Math.round(apiTime),
                    response: apiResult
                  };
                  console.log('apiRequest Test:', results.apiRequest);
                } catch (apiError: any) {
                  results.apiRequest = {
                    error: apiError.message,
                    name: apiError.name,
                    stack: apiError.stack
                  };
                  console.error('apiRequest Error:', results.apiRequest);
                }
                
                // 6. Test actual profile saving with PUT method (bypasses POST blocking)
                console.log('📋 STEP 6: Profile Save Simulation (PUT method)');
                try {
                  const profileStart = performance.now();
                  const profileResponse = await apiRequest('PUT', '/api/profile', {
                    fullName: 'Debug Test User',
                    email: 'debug@test.com',
                    jobTitle: 'Debug Engineer',
                    company: 'Debug Corp',
                    phoneNumber: '+1234567890',
                    testMode: true,
                    timestamp: Date.now()
                  });
                  const profileTime = performance.now() - profileStart;
                  
                  const profileResult = await profileResponse.json();
                  results.profileSave = {
                    ok: profileResponse.ok,
                    status: profileResponse.status,
                    timing: Math.round(profileTime),
                    response: profileResult
                  };
                  console.log('Profile Save Test:', results.profileSave);
                } catch (profileError: any) {
                  results.profileSave = {
                    error: profileError.message,
                    name: profileError.name,
                    stack: profileError.stack
                  };
                  console.error('Profile Save Error:', results.profileSave);
                }
                
                // Final Summary
                console.log('🎯 COMPREHENSIVE DEBUG RESULTS:');
                console.log(JSON.stringify(results, null, 2));
                
                // Determine the issue with definitive diagnosis
                let diagnosis = 'UNKNOWN';
                if (!results.getTest?.ok) {
                  diagnosis = 'NETWORK_FAILURE';
                } else if (!results.rawPost?.reached) {
                  if (results.rawPost?.error) {
                    diagnosis = 'POST_REQUESTS_BLOCKED_NETWORK';
                  } else if (results.rawPost?.status === 404) {
                    diagnosis = 'POST_ENDPOINT_MISSING';
                  } else {
                    diagnosis = 'POST_REQUESTS_NOT_REACHING_SERVER';
                  }
                } else if (results.serviceWorker?.waitingWorker) {
                  diagnosis = 'SERVICE_WORKER_NEEDS_REFRESH';
                } else if (!results.serviceWorker?.hasPostFix) {
                  diagnosis = 'OLD_SERVICE_WORKER_ACTIVE';
                } else if (results.apiRequest?.error || !results.apiRequest?.ok) {
                  diagnosis = 'API_UTILITY_ISSUE';
                } else if (results.profileSave?.error || !results.profileSave?.ok) {
                  diagnosis = 'PROFILE_ENDPOINT_ISSUE';
                } else {
                  diagnosis = 'ALL_TESTS_PASSED';
                }
                
                console.log(`🔬 DIAGNOSIS: ${diagnosis}`);
                
                toast({ 
                  title: `Debug Complete: ${diagnosis}`, 
                  description: "Check console for detailed results",
                  variant: diagnosis.includes('PASSED') ? 'default' : 'destructive'
                });
                
              } catch (error: any) {
                console.error('🚨 CRITICAL DEBUG ERROR:', error);
                toast({ 
                  title: "Debug failed", 
                  description: error.message, 
                  variant: "destructive" 
                });
              }
            }}
          >
            🔬 Comprehensive POST Debug
          </Button>
        </div>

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
    </div>
  );
}
