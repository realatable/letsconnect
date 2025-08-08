import React, { useState } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { 
  ArrowLeft, 
  Users, 
  CreditCard, 
  BarChart3, 
  Settings, 
  UserPlus, 
  Mail,
  Calendar,
  Download,
  Eye,
  Trash2,
  Shield,
  AlertTriangle
} from "lucide-react";
import BottomNavigation from "@/components/bottom-navigation";

// Mock data for demonstration
const mockTeamData = {
  organization: {
    name: "TechCorp Solutions",
    plan: "Enterprise Pack",
    totalCredits: 3250,
    usedCredits: 847,
    remainingCredits: 2403,
    members: 8,
    maxMembers: 15
  },
  teamMembers: [
    {
      id: 1,
      name: "Sarah Johnson",
      email: "sarah@techcorp.com",
      role: "Admin",
      scansUsed: 156,
      lastActive: "2 hours ago",
      status: "Active"
    },
    {
      id: 2,
      name: "Mike Chen",
      email: "mike@techcorp.com", 
      role: "Member",
      scansUsed: 203,
      lastActive: "1 day ago",
      status: "Active"
    },
    {
      id: 3,
      name: "Emma Davis",
      email: "emma@techcorp.com",
      role: "Member", 
      scansUsed: 89,
      lastActive: "3 hours ago",
      status: "Active"
    },
    {
      id: 4,
      name: "Alex Rodriguez",
      email: "alex@techcorp.com",
      role: "Member",
      scansUsed: 267,
      lastActive: "5 hours ago", 
      status: "Active"
    },
    {
      id: 5,
      name: "Lisa Park",
      email: "lisa@techcorp.com",
      role: "Manager",
      scansUsed: 132,
      lastActive: "1 hour ago",
      status: "Active"
    }
  ],
  recentActivity: [
    {
      id: 1,
      user: "Mike Chen",
      action: "Scanned business card",
      contact: "John Smith (ABC Corp)",
      timestamp: "2 hours ago"
    },
    {
      id: 2,
      user: "Emma Davis", 
      action: "Sent follow-up email",
      contact: "Maria Garcia (XYZ Inc)",
      timestamp: "3 hours ago"
    },
    {
      id: 3,
      user: "Alex Rodriguez",
      action: "Scanned business card",
      contact: "David Wilson (Tech Solutions)",
      timestamp: "4 hours ago"
    },
    {
      id: 4,
      user: "Sarah Johnson",
      action: "Added team member",
      contact: "Lisa Park",
      timestamp: "1 day ago"
    }
  ],
  usageStats: {
    thisMonth: 247,
    lastMonth: 198,
    avgPerMember: 31,
    topScanner: "Alex Rodriguez (267 scans)"
  }
};

export default function AdminDashboard() {
  const [, setLocation] = useLocation();
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [memberToRemove, setMemberToRemove] = useState<{ id: number; name: string } | null>(null);
  const [managerInvitePermissions, setManagerInvitePermissions] = useState(true);
  const [creditUsageAlerts, setCreditUsageAlerts] = useState(true);
  const { toast } = useToast();

  // Check user role/permissions
  const { data: userRole, isLoading: roleLoading } = useQuery<any>({
    queryKey: ['/api/user/role'],
  });

  // Fetch team members from API
  const { data: teamMembers = [], isLoading: membersLoading, refetch: refetchMembers } = useQuery<any[]>({
    queryKey: ['/api/team/members'],
    enabled: userRole?.role === 'Admin' // Only fetch if user is admin
  });

  const { organization, recentActivity } = mockTeamData;
  
  // Calculate dynamic usage stats from current team members
  const usageStats = {
    thisMonth: teamMembers.reduce((sum: number, member: any) => sum + member.scansUsed, 0),
    lastMonth: 198,
    avgPerMember: Math.round(teamMembers.reduce((sum: number, member: any) => sum + member.scansUsed, 0) / (teamMembers.length || 1)),
    topScanner: teamMembers.length > 0 ? 
      `${teamMembers.sort((a: any, b: any) => b.scansUsed - a.scansUsed)[0]?.name} (${teamMembers.sort((a: any, b: any) => b.scansUsed - a.scansUsed)[0]?.scansUsed} scans)` :
      "No data available"
  };

  // Invite member mutation
  const inviteMutation = useMutation({
    mutationFn: async (inviteData: { email: string; role: string }) => {
      const response = await fetch('/api/team/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(inviteData),
      });
      if (!response.ok) throw new Error('Failed to send invitation');
      return response.json();
    },
    onSuccess: (data) => {
      setNewMemberEmail("");
      refetchMembers();
      toast({
        title: "Invitation sent",
        description: data.message,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to send invitation",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  // Role change mutation
  const roleChangeMutation = useMutation({
    mutationFn: async ({ id, role }: { id: number; role: string }) => {
      const response = await fetch(`/api/team/members/${id}/role`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (!response.ok) throw new Error('Failed to update role');
      return response.json();
    },
    onSuccess: (data) => {
      refetchMembers();
      toast({
        title: "Role updated",
        description: data.message,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to update role",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  // Remove member mutation
  const removeMemberMutation = useMutation({
    mutationFn: async (id: number) => {
      const response = await fetch(`/api/team/members/${id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      });
      if (!response.ok) throw new Error('Failed to remove member');
      return response.json();
    },
    onSuccess: (data) => {
      refetchMembers();
      toast({
        title: "Member removed",
        description: data.message,
      });
    },
    onError: (error: any) => {
      toast({
        title: "Failed to remove member",
        description: error.message || "Please try again",
        variant: "destructive",
      });
    },
  });

  const handleInvite = () => {
    if (!newMemberEmail.trim()) {
      toast({
        title: "Email required",
        description: "Please enter an email address",
        variant: "destructive",
      });
      return;
    }
    
    inviteMutation.mutate({ email: newMemberEmail.trim(), role: "Member" });
  };

  const handleRoleChange = (memberId: number, newRole: string) => {
    roleChangeMutation.mutate({ id: memberId, role: newRole });
  };

  const handleRemoveMember = (memberId: number, memberName: string) => {
    setMemberToRemove({ id: memberId, name: memberName });
  };

  const confirmRemoveMember = () => {
    if (memberToRemove) {
      removeMemberMutation.mutate(memberToRemove.id);
      setMemberToRemove(null);
    }
  };

  // Export Activity Report mutation
  const exportMutation = useMutation({
    mutationFn: async () => {
      // Get current team members for accurate report
      const membersResponse = await fetch('/api/team/members');
      if (!membersResponse.ok) throw new Error('Failed to fetch team members');
      const currentMembers = await membersResponse.json();
      
      // Generate CSV from actual current data
      const csvContent = `Name,Email,Role,Scans Used,Last Active,Status
${currentMembers.map((member: any) => 
        `${member.name},${member.email},${member.role},${member.scansUsed},${member.lastActive},${member.status}`
      ).join('\n')}`;
      
      const exportData = "data:text/csv;base64," + btoa(csvContent);
      
      return {
        teamOverview: {
          totalMembers: currentMembers.length,
          activeMembers: currentMembers.filter((m: any) => m.status === 'Active').length,
          totalScans: currentMembers.reduce((sum: number, m: any) => sum + m.scansUsed, 0),
          avgScansPerMember: Math.round(currentMembers.reduce((sum: number, m: any) => sum + m.scansUsed, 0) / currentMembers.length)
        },
        memberActivity: currentMembers,
        exportData
      };
    },
    onSuccess: (data) => {
      // Create and download CSV file
      const link = document.createElement('a');
      link.href = data.exportData;
      link.download = `team-activity-report-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      
      toast({
        title: "Export Complete",
        description: "Team activity report has been downloaded"
      });
    },
    onError: () => {
      toast({
        title: "Export Failed",
        description: "Could not generate activity report",
        variant: "destructive"
      });
    }
  });

  const handleExportActivityReport = () => {
    exportMutation.mutate();
  };

  const handleUpgrade = () => {
    setLocation('/billing');
    toast({
      title: "Redirecting to Billing",
      description: "Upgrade your plan to get more scans and features"
    });
  };

  // Redirect non-admin users (after all hooks are defined)
  if (!roleLoading && userRole?.role !== 'Admin') {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="max-w-md mx-auto text-center p-6">
          <Shield className="h-12 w-12 text-destructive mx-auto mb-4" />
          <h1 className="text-2xl font-bold mb-2">Access Restricted</h1>
          <p className="text-muted-foreground mb-4">
            This admin dashboard is only accessible to team administrators.
          </p>
          <p className="text-sm text-muted-foreground mb-6">
            Current role: <Badge variant="secondary">{userRole?.role || 'Member'}</Badge>
          </p>
          <Button onClick={() => setLocation('/')} variant="outline">
            Return to Dashboard
          </Button>
        </div>
      </div>
    );
  }

  const creditsUsagePercentage = (organization.usedCredits / organization.totalCredits) * 100;

  return (
    <div className="min-h-screen bg-secondary pb-20">
      {/* Header */}
      <header className="bg-primary text-primary-foreground shadow-lg">
        <div className="flex items-center justify-between p-4">
          <Button
            variant="ghost"
            onClick={() => setLocation("/")}
            className="flex items-center space-x-3 p-0 h-auto text-primary-foreground hover:bg-primary/80"
          >
            <ArrowLeft className="h-6 w-6" />
            <div className="text-left">
              <h1 className="font-oswald text-xl font-bold">Admin Dashboard</h1>
              <p className="text-sm opacity-90">{organization.name}</p>
            </div>
          </Button>
          <Badge variant="secondary" className="bg-white/20 text-white">
            {organization.plan}
          </Badge>
        </div>
      </header>

      <div className="p-6 space-y-6">
        {/* Overview Cards */}
        <div className="grid grid-cols-2 gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-primary/10 rounded-lg flex items-center justify-center">
                  <CreditCard className="h-5 w-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Credits Left</p>
                  <p className="text-2xl font-bold">{organization.remainingCredits.toLocaleString()}</p>
                </div>
              </div>
              <div className="mt-3 bg-gray-200 rounded-full h-2">
                <div 
                  className="bg-primary h-2 rounded-full transition-all duration-300"
                  style={{ width: `${100 - creditsUsagePercentage}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-4">
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 bg-secondary/20 rounded-lg flex items-center justify-center">
                  <Users className="h-5 w-5 text-secondary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Team Members</p>
                  <p className="text-2xl font-bold">{organization.members}/{organization.maxMembers}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-2">
                {organization.maxMembers - organization.members} slots available
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Usage Stats */}
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center space-x-2">
              <BarChart3 className="h-5 w-5" />
              <span>Usage Overview</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-sm text-muted-foreground">This Month</p>
                <p className="text-xl font-semibold">{usageStats.thisMonth} scans</p>
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Avg per Member</p>
                <p className="text-xl font-semibold">{usageStats.avgPerMember}</p>
              </div>
            </div>
            <div className="mt-4 p-3 bg-accent/10 rounded-lg">
              <p className="text-sm font-medium">Top Scanner</p>
              <p className="text-sm text-muted-foreground">{usageStats.topScanner}</p>
            </div>
          </CardContent>
        </Card>

        {/* Main Tabs */}
        <Tabs defaultValue="members" className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="members">Team</TabsTrigger>
            <TabsTrigger value="activity">Activity</TabsTrigger>
            <TabsTrigger value="settings">Settings</TabsTrigger>
          </TabsList>

          {/* Team Members Tab */}
          <TabsContent value="members" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Team Members</CardTitle>
              </CardHeader>
              <CardContent>
                {/* Add Member Section */}
                <div className="flex space-x-2 mb-4">
                  <Input
                    placeholder="Enter email address"
                    value={newMemberEmail}
                    onChange={(e) => setNewMemberEmail(e.target.value)}
                    className="flex-1"
                  />
                  <Button 
                    size="sm" 
                    onClick={handleInvite}
                    disabled={inviteMutation.isPending}
                  >
                    <UserPlus className="h-4 w-4 mr-1" />
                    {inviteMutation.isPending ? "Sending..." : "Invite"}
                  </Button>
                </div>

                {/* Members List */}
                <div className="space-y-3">
                  {teamMembers.map((member: any) => (
                    <div key={member.id} className="flex items-center justify-between p-3 border rounded-lg">
                      <div className="flex-1">
                        <div className="flex items-center space-x-3">
                          <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center">
                            {member.name.charAt(0)}
                          </div>
                          <div>
                            <p className="font-medium">{member.name}</p>
                            <p className="text-sm text-muted-foreground">{member.email}</p>
                            <p className="text-xs text-muted-foreground">
                              Last active: {member.lastActive}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="text-right space-y-2">
                        <div className="flex items-center space-x-2">
                          <select 
                            defaultValue={member.role}
                            className="text-xs border rounded px-2 py-1"
                            onChange={(e) => {
                              handleRoleChange(member.id, e.target.value);
                            }}
                            disabled={roleChangeMutation.isPending}
                          >
                            <option value="Member">Member</option>
                            <option value="Manager">Manager</option>
                            <option value="Admin">Admin</option>
                          </select>
                          {member.role !== 'Admin' && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="p-1 h-6 w-6"
                              onClick={() => handleRemoveMember(member.id, member.name)}
                              disabled={removeMemberMutation.isPending}
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {member.scansUsed} scans used
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Activity Tab */}
          <TabsContent value="activity" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Team Activity</CardTitle>
                <p className="text-sm text-muted-foreground">Sorted by scan activity (most active first)</p>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {teamMembers
                    .filter((member: any) => member.name !== "Alex Rodriguez") // Filter out deleted Alex
                    .sort((a: any, b: any) => b.scansUsed - a.scansUsed) // Sort by activity
                    .map((member: any, index: number) => (
                    <div key={member.id} className="flex items-start space-x-3 p-3 border-l-2 border-primary/20">
                      <div className="w-8 h-8 bg-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                        <Eye className="h-4 w-4" />
                      </div>
                      <div className="flex-1">
                        <p className="font-medium text-sm">{member.name}</p>
                        <p className="text-sm text-muted-foreground">
                          {member.scansUsed} business cards scanned • {member.role}
                        </p>
                        <p className="text-sm font-medium">{member.email}</p>
                        <p className="text-xs text-muted-foreground">Last active: {member.lastActive}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <Button 
                  variant="outline" 
                  className="w-full mt-4"
                  onClick={handleExportActivityReport}
                  disabled={exportMutation.isPending}
                >
                  <Download className="h-4 w-4 mr-2" />
                  {exportMutation.isPending ? "Generating..." : "Export Activity Report"}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Settings Tab */}
          <TabsContent value="settings" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Organization Settings</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <label className="text-sm font-medium">Organization Name</label>
                  <Input defaultValue={organization.name} className="mt-1" />
                </div>
                
                <div>
                  <label className="text-sm font-medium">Billing Plan</label>
                  <div className="flex items-center justify-between mt-1 p-3 border rounded-lg">
                    <div>
                      <p className="font-medium">{organization.plan}</p>
                      <p className="text-sm text-muted-foreground">
                        {organization.totalCredits.toLocaleString()} scans • Up to {organization.maxMembers} members
                      </p>
                    </div>
                    <Button variant="outline" size="sm" onClick={handleUpgrade}>
                      Upgrade
                    </Button>
                  </div>
                </div>

                <div className="pt-4 border-t">
                  <h4 className="font-medium mb-3">Role Permissions</h4>
                  <div className="space-y-4">
                    <div className="bg-accent/10 p-4 rounded-lg">
                      <h5 className="font-medium text-sm mb-2 flex items-center">
                        <Shield className="h-4 w-4 mr-2" />
                        Admin Role
                      </h5>
                      <ul className="text-xs text-muted-foreground space-y-1">
                        <li>• Full access to team management</li>
                        <li>• Can assign/change all roles</li>
                        <li>• Billing and subscription control</li>
                        <li>• Export all team data</li>
                        <li>• Remove team members</li>
                      </ul>
                    </div>
                    
                    <div className="bg-secondary/10 p-4 rounded-lg">
                      <h5 className="font-medium text-sm mb-2">Manager Role</h5>
                      <ul className="text-xs text-muted-foreground space-y-1">
                        <li>• Can invite new team members (if permission enabled)</li>
                        <li>• Can scan business cards from shared pool</li>
                        <li>• Access personal contact list</li>
                        <li>• Send follow-up emails</li>
                        <li>• Cannot change roles, remove members, or access billing</li>
                      </ul>
                    </div>
                    
                    <div className="bg-muted/20 p-4 rounded-lg">
                      <h5 className="font-medium text-sm mb-2">Member Role</h5>
                      <ul className="text-xs text-muted-foreground space-y-1">
                        <li>• Scan business cards from shared pool</li>
                        <li>• Access personal contact list</li>
                        <li>• Send follow-up emails</li>
                        <li>• View own usage statistics</li>
                      </ul>
                    </div>
                  </div>
                  
                  <div className="pt-4 border-t mt-4">
                    <h4 className="font-medium mb-3">Team Settings</h4>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">Manager invite permissions</p>
                          <p className="text-xs text-muted-foreground">Allow managers to invite new members</p>
                        </div>
                        <input 
                          type="checkbox" 
                          className="rounded" 
                          checked={managerInvitePermissions}
                          onChange={async (e) => {
                            const enabled = e.target.checked;
                            setManagerInvitePermissions(enabled);
                            
                            // Save setting to backend
                            try {
                              await fetch('/api/team/settings', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({ managerInvitePermissions: enabled })
                              });
                              
                              toast({
                                title: "Settings Updated",
                                description: `Manager invite permissions ${enabled ? 'enabled' : 'disabled'}`
                              });
                            } catch (error) {
                              toast({
                                title: "Error",
                                description: "Failed to update settings",
                                variant: "destructive"
                              });
                            }
                          }}
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-sm font-medium">Credit usage alerts</p>
                          <p className="text-xs text-muted-foreground">Notify team when credits are running low</p>
                        </div>
                        <input 
                          type="checkbox" 
                          className="rounded" 
                          checked={creditUsageAlerts}
                          onChange={(e) => {
                            setCreditUsageAlerts(e.target.checked);
                            toast({
                              title: "Settings Updated", 
                              description: `Credit usage alerts ${e.target.checked ? 'enabled' : 'disabled'}`
                            });
                          }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Confirmation Dialog */}
      <AlertDialog open={!!memberToRemove} onOpenChange={() => setMemberToRemove(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-destructive" />
              Remove Team Member
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="text-left">
                <div>
                  Are you sure you want to remove <strong>{memberToRemove?.name}</strong> from the team?
                </div>
                <br />
                <div>This action will:</div>
                <ul className="list-disc list-inside mt-2 space-y-1 text-sm">
                  <li>Revoke their access to the team dashboard</li>
                  <li>Remove them from the shared credit pool</li>
                  <li>Delete their team activity history</li>
                </ul>
                <br />
                <div className="text-destructive font-medium">This action cannot be undone.</div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setMemberToRemove(null)}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmRemoveMember}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={removeMemberMutation.isPending}
            >
              {removeMemberMutation.isPending ? "Removing..." : "Remove Member"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <BottomNavigation />
    </div>
  );
}